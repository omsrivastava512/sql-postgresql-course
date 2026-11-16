import assert from 'node:assert/strict';
import { requestConfig, sessionFrom, signIn, signUp, signOut, confirmSignup, providerRequest, dataRequest, command } from '../labs/36-onboarding-repair/request.mjs';
import { invitation, removeMember } from '../labs/37-membership-invitations/request.mjs';
import { twoSessions, observeStores } from '../labs/38-sessions-and-access/request.mjs';

const originalFetch = globalThis.fetch;
const originalUrl = process.env.COURSE_SUPABASE_URL;
const originalKey = process.env.COURSE_SUPABASE_PUBLISHABLE_KEY;
const config = { url: 'https://fixture.example.test', key: 'sb_publishable_fixture' };
const calls = [];
let replies = [];
let checks = 0;

function equal(actual, expected) {
  assert.deepEqual(actual, expected);
  checks++;
}

function sessionBody(id) {
  return { access_token: 'fixture.' + Buffer.from(JSON.stringify({ session_id: id, exp: 4102444800 })).toString('base64url') + '.unsigned', user: { id: 'alice' } };
}

function queue(...values) {
  calls.length = 0;
  replies = values;
}

globalThis.fetch = async (url, options) => {
  calls.push({ url, ...options, body: options.body === undefined ? undefined : JSON.parse(options.body) });
  const reply = replies.shift();
  if (reply instanceof Error) throw reply;
  if (!reply) throw new Error('Unexpected extra request.');
  return new Response(reply.body === null ? null : JSON.stringify(reply.body), { status: reply.status });
};

try {
  process.env.COURSE_SUPABASE_URL = config.url;
  process.env.COURSE_SUPABASE_PUBLISHABLE_KEY = config.key;
  equal(requestConfig(), config);
  process.env.COURSE_SUPABASE_URL = 'http://public.example.test';
  assert.throws(() => requestConfig(), /HTTPS/); checks++;
  process.env.COURSE_SUPABASE_URL = config.url;
  process.env.COURSE_SUPABASE_PUBLISHABLE_KEY = 'sb_secret_fixture';
  assert.throws(() => requestConfig(), /publishable/); checks++;

  queue({ status: 200, body: sessionBody('A') }, { status: 200, body: sessionBody('B') });
  const sessions = await twoSessions(config, { email: 'fixture@example.test', password: 'private-password' });
  equal([sessions.a.actor, sessions.b.actor, sessions.a.sessionId, sessions.b.sessionId], ['alice', 'alice', 'A', 'B']);
  equal(calls.map(call => call.url), [config.url + '/auth/v1/token?grant_type=password', config.url + '/auth/v1/token?grant_type=password']);
  equal(calls[0].redirect, 'error');
  equal(calls[0].headers.Authorization, undefined);
  queue({ status: 200, body: sessionBody('A') }, { status: 200, body: sessionBody('A') });
  await assert.rejects(twoSessions(config, { email: 'e', password: 'p' }), /independent/); checks++;
  assert.throws(() => sessionFrom({ access_token: 'invalid', user: { id: 'alice' } }), /session_id/); checks++;

  for (const scope of ['local', 'global']) {
    queue({ status: 204, body: null });
    await signOut(config, sessions.a, scope);
    equal(calls[0].url, config.url + '/auth/v1/logout?scope=' + scope);
    equal(calls[0].headers.Authorization, 'Bearer ' + sessions.a.token);
    equal(sessions.a.sessionId, 'A');
  }
  queue();
  await assert.rejects(signOut(config, sessions.a), /explicit/); checks++;
  equal(calls.length, 0);
  queue({ status: 200, body: { user: { id: 'opaque' } } });
  await signUp(config, 'e', 'p');
  equal(calls[0].body, { email: 'e', password: 'p' });
  queue({ status: 200, body: sessionBody('C') });
  await confirmSignup(config, 'private-token-hash');
  equal(calls[0].body, { type: 'signup', token_hash: 'private-token-hash' });
  queue({ status: 200, body: { id: 'alice' } });
  await providerRequest(config, 'user', { data: { course_admin: true } }, sessions.a.token);
  equal(calls[0].method, 'PUT');
  equal(calls[0].url, config.url + '/auth/v1/user');
  equal(calls[0].headers.Authorization, 'Bearer ' + sessions.a.token);
  equal(calls[0].body, { data: { course_admin: true } });
  queue(new Error('Network error containing a private URL'));
  await assert.rejects(signUp(config, 'e', 'p'), error => error.code === 'OUTCOME_UNKNOWN' && !error.message.includes('private URL')); checks++;
  equal(calls.length, 1);
  queue({ status: 400, body: { error_code: 'email_not_confirmed', msg: 'private details' } });
  await assert.rejects(signIn(config, 'e', 'p'), error => error.code === 'email_not_confirmed' && !error.message.includes('private details')); checks++;

  queue({ status: 200, body: [] });
  await dataRequest(config, sessions.a.token, 'course_auth36_api', 'profiles', { method: 'PATCH', body: { display_name: 'Alice' }, representation: true });
  equal(calls[0].headers['Content-Profile'], 'course_auth36_api');
  equal(calls[0].headers.Prefer, 'return=representation');
  for (const schema of ['course_auth35_api', 'public', 'course_auth39_api']) {
    await assert.rejects(dataRequest(config, null, schema, 'profiles'), /lifecycle/); checks++;
  }
  await assert.rejects(dataRequest(config, null, 'course_auth36_api', '../admin'), /relative/); checks++;
  queue({ status: 200, body: [] });
  await dataRequest(config, null, 'course_auth36_api', 'profiles');
  equal(calls[0].headers.Authorization, undefined);

  queue({ status: 409, body: { code: '40001' } }, { status: 409, body: { code: '40P01' } }, { status: 200, body: { state: 'pending' } });
  equal(await invitation(config, 'token', 'create', 'North', 'stable-key', 'alice', '2099-01-01T00:00:00Z'), { state: 'pending' });
  equal(calls.length, 3);
  equal(calls[0].body, calls[2].body);
  equal(calls[0].body, { p_store: 'North', p_key: 'stable-key', p_target_actor: 'alice', p_expires_at: '2099-01-01T00:00:00Z' });
  queue(...Array.from({ length: 3 }, () => ({ status: 409, body: { code: '40001' } })));
  await assert.rejects(command(config, 'token', 36, 'repair_profile'), error => error.code === '40001'); checks++;
  equal(calls.length, 3);
  queue({ status: 400, body: { code: 'P0001', details: 'invitation_expired' } });
  await assert.rejects(invitation(config, 'token', 'accept', 'North', 'expired'), error => error.code === 'P0001' && error.detail === 'invitation_expired'); checks++;
  equal(calls.length, 1);
  queue({ status: 403, body: { code: '42501' } });
  await assert.rejects(command(config, 'token', 38, 'read_store', { p_store: 'North' }), error => error.code === '42501'); checks++;
  equal(calls.length, 1);
  queue(new Error('Disconnected'));
  await assert.rejects(removeMember(config, 'token', 'North', 17), error => error.code === 'OUTCOME_UNKNOWN'); checks++;
  equal(calls.length, 1);
  equal(calls[0].body, { p_store: 'North', p_membership_id: 17 });
  queue({ status: 200, body: { active: false } });
  await removeMember(config, 'token', 'North', 17, 38);
  equal(calls[0].url, config.url + '/rest/v1/rpc/remove_member');
  equal(calls[0].headers['Content-Profile'], 'course_auth38_api');
  await assert.rejects(removeMember(config, 'token', 'North', NaN), /exact positive/); checks++;

  queue({ status: 403, body: { code: '42501' } }, { status: 200, body: { store: 'South' } }, { status: 403, body: { code: '42501' } }, { status: 200, body: { store: 'South' } });
  const observations = await observeStores(config, sessions);
  equal(observations.map(row => [row.alias, row.store, row.code || 'allowed']), [['a', 'North', '42501'], ['a', 'South', 'allowed'], ['b', 'North', '42501'], ['b', 'South', 'allowed']]);
  equal(JSON.stringify(observations).includes(sessions.a.token), false);
  equal(replies.length, 0);
  console.log('PASS ' + checks + ' offline lifecycle client assertions; fetch responses are mocked, not live Auth/API evidence.');
} finally {
  globalThis.fetch = originalFetch;
  if (originalUrl === undefined) delete process.env.COURSE_SUPABASE_URL; else process.env.COURSE_SUPABASE_URL = originalUrl;
  if (originalKey === undefined) delete process.env.COURSE_SUPABASE_PUBLISHABLE_KEY; else process.env.COURSE_SUPABASE_PUBLISHABLE_KEY = originalKey;
}
