import { readFile } from 'node:fs/promises';
import { setTimeout } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { requestConfig } from '../33-request-identity/request.mjs';

export { requestConfig };

export async function fixtureUser(alias) {
  const data = JSON.parse(await readFile(process.env.COURSE_LIFECYCLE_MANIFEST || '.env.account-lifecycle.json', 'utf8'));
  if (data.url !== requestConfig().url) throw new Error('The lifecycle manifest belongs to another project.');
  const user = data.users[alias];
  if (!user?.id || !user.email || !user.password) throw new Error('Choose a fully provisioned lifecycle fixture alias.');
  return user;
}

export async function providerRequest(config, path, body, token) {
  if (!['signup', 'verify', 'user', 'token?grant_type=password', 'logout?scope=local', 'logout?scope=global'].includes(path)) {
    throw new Error('Choose a supported lifecycle Auth operation.');
  }
  const headers = { apikey: config.key, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  let response;
  let result;
  try {
    response = await fetch(config.url + '/auth/v1/' + path, {
      method: path === 'user' ? 'PUT' : 'POST', headers, body: JSON.stringify(body),
      redirect: 'error', signal: AbortSignal.timeout(20000)
    });
    const text = await response.text();
    result = text ? JSON.parse(text) : null;
  } catch {
    const error = new Error('Auth outcome unknown; reconcile the same fixture account/session before another attempt.');
    error.code = 'OUTCOME_UNKNOWN';
    throw error;
  }
  if (!response.ok) {
    const error = new Error('Auth request rejected: HTTP ' + response.status);
    error.status = response.status;
    error.code = result?.error_code || result?.code;
    throw error;
  }
  return { status: response.status, body: result };
}

export function sessionFrom(body) {
  if (!body?.access_token || !body.user?.id) throw new Error('Auth did not return an access token and user ID.');
  let claims;
  try { claims = JSON.parse(Buffer.from(body.access_token.split('.')[1], 'base64url').toString()); } catch {}
  if (!claims?.session_id || !Number.isFinite(claims.exp)) throw new Error('The fixture requires session_id and expiry claims for observation.');
  return { token: body.access_token, actor: body.user.id, sessionId: claims.session_id, expiresAt: claims.exp };
}

export async function signIn(config, email, password) {
  return sessionFrom((await providerRequest(config, 'token?grant_type=password', { email, password })).body);
}

export async function signUp(config, email, password) {
  return providerRequest(config, 'signup', { email, password });
}

export async function confirmSignup(config, tokenHash) {
  return sessionFrom((await providerRequest(config, 'verify', { type: 'signup', token_hash: tokenHash })).body);
}

export async function signOut(config, session, scope) {
  if (!['local', 'global'].includes(scope)) throw new Error('Choose explicit local or global logout scope.');
  await providerRequest(config, 'logout?scope=' + scope, {}, session.token);
}

export async function dataRequest(config, token, schema, resource, options = {}) {
  if (!/^course_auth(36|37|38)_(api|private)$/.test(schema)) throw new Error('Choose a lifecycle fixture schema.');
  if (!/^[a-z_][a-z0-9_/?=&.,()%*+:-]*$/i.test(resource) || resource.includes('..')) throw new Error('Use a relative Data API resource.');
  const headers = { apikey: config.key, 'Accept-Profile': schema, 'Content-Profile': schema };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.representation) headers.Prefer = 'return=representation';
  const response = await fetch(config.url + '/rest/v1/' + resource, {
    method: options.method || 'GET', headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    redirect: 'error', signal: options.signal || AbortSignal.timeout(20000)
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

export async function command(config, token, number, name, payload = {}) {
  if (![36, 37, 38].includes(number) || !/^[a-z_]+$/.test(name)) throw new Error('Choose a lifecycle RPC.');
  for (let attempt = 1; ; attempt++) {
    let response;
    try {
      response = await dataRequest(config, token, 'course_auth' + number + '_api', 'rpc/' + name, { method: 'POST', body: payload });
    } catch {
      const error = new Error('RPC outcome unknown; inspect or repeat the same operation with the same key, payload or membership ID.');
      error.code = 'OUTCOME_UNKNOWN';
      throw error;
    }
    if (response.status >= 200 && response.status < 300) return response.body;
    if (!['40001', '40P01'].includes(response.body?.code) || attempt === 3) {
      const error = new Error('RPC rejected: HTTP ' + response.status);
      error.status = response.status;
      error.code = response.body?.code;
      error.detail = response.body?.details;
      throw error;
    }
    await setTimeout(attempt * 100 + Math.floor(Math.random() * 51));
  }
}

export async function privateInput(prompt) {
  if (!process.stdin.isTTY) throw new Error('Private confirmation input requires an interactive terminal.');
  process.stdout.write(prompt + ' (input hidden): ');
  const wasRaw = process.stdin.isRaw;
  process.stdin.setRawMode(true);
  process.stdin.resume();
  return new Promise((resolve, reject) => {
    let value = '';
    function finish(error) {
      process.stdin.off('data', onData);
      process.stdin.setRawMode(wasRaw);
      process.stdin.pause();
      process.stdout.write('\n');
      if (error) reject(error); else resolve(value);
    }
    function onData(buffer) {
      for (const character of buffer.toString()) {
        if (character === '\u0003') return finish(new Error('Private input cancelled.'));
        if (character === '\r' || character === '\n') return finish();
        if (character === '\u007f' || character === '\b') value = value.slice(0, -1);
        else if (character >= ' ') value += character;
      }
    }
    process.stdin.on('data', onData);
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const config = requestConfig();
  const alias = process.argv[2] || 'alice';
  const action = process.argv[3] || 'inspect';
  if (!['inspect', 'repair', 'name', 'signup', 'confirm'].includes(action)) throw new Error('Usage: request.mjs <alias> <inspect|repair|name|signup|confirm> [display-name]');
  if (action === 'signup') {
    const email = await privateInput('Disposable fixture email');
    const password = await privateInput('Fixture password');
    const result = await signUp(config, email, password);
    console.log(JSON.stringify({ action, status: result.status, reconciliationRequired: true }));
  } else if (action === 'confirm') {
    const session = await confirmSignup(config, await privateInput('Captured signup TokenHash'));
    console.log(JSON.stringify({ action, actor: session.actor, expiresAt: session.expiresAt }));
  } else {
    const user = alias === 'anon' ? null : await fixtureUser(alias);
    const session = user ? await signIn(config, user.email, user.password) : null;
    if (action === 'repair') console.log(JSON.stringify(await command(config, session?.token, 36, 'repair_profile')));
    if (action === 'name') {
      if (process.argv[4] === undefined) throw new Error('Supply a display name; an empty string clears it.');
      const displayName = process.argv[4].trim() || null;
      console.log(JSON.stringify(await dataRequest(config, session?.token, 'course_auth36_api', 'profiles?select=actor,display_name', {
        method: 'PATCH', body: { display_name: displayName }, representation: true
      })));
    }
    if (action === 'inspect') {
      console.log(JSON.stringify(await dataRequest(config, session?.token, 'course_auth36_api', 'profiles?select=actor,display_name')));
      console.log(JSON.stringify(await command(config, session?.token, 36, 'my_stores')));
    }
  }
}
