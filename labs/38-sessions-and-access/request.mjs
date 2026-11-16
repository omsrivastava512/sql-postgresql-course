import { pathToFileURL } from 'node:url';
import { requestConfig, fixtureUser, signIn, signOut, command } from '../36-onboarding-repair/request.mjs';
import { removeMember } from '../37-membership-invitations/request.mjs';

export async function twoSessions(config, user) {
  const a = await signIn(config, user.email, user.password);
  const b = await signIn(config, user.email, user.password);
  if (a.actor !== b.actor || a.sessionId === b.sessionId) throw new Error('Expected the same actor and two independent provider sessions.');
  return { a, b };
}

export async function observeStores(config, sessions, stores = ['North', 'South']) {
  const observations = [];
  for (const [alias, session] of Object.entries(sessions)) {
    for (const store of stores) {
      try {
        observations.push({ alias, store, expiresAt: session.expiresAt, result: await command(config, session.token, 38, 'read_store', { p_store: store }) });
      } catch (error) {
        observations.push({ alias, store, expiresAt: session.expiresAt, status: error.status, code: error.code });
      }
    }
  }
  return observations;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const config = requestConfig();
  const [action = 'inspect', value, other] = process.argv.slice(2);
  if (!['inspect', 'logout', 'remove', 'receipt'].includes(action)) throw new Error('Usage: request.mjs inspect | logout <local|global> | remove <store> <membership-ID> | receipt <store> <key>');
  if (action === 'logout' && !['local', 'global'].includes(value)) throw new Error('Choose explicit local or global scope.');
  const user = await fixtureUser('alice');
  const sessions = await twoSessions(config, user);
  console.log(JSON.stringify({ stage: 'before', observations: await observeStores(config, sessions) }));
  if (action === 'logout') {
    if (sessions.a.expiresAt - Date.now() / 1000 < 30) throw new Error('Too little token lifetime for a logout observation; restart with fresh sessions.');
    await signOut(config, sessions.a, value);
    console.log('Provider accepted logout; retained token copies are used only for this observation. Inspect provider session rows separately.');
  }
  if (action === 'remove') {
    if (!value || !other) throw new Error('Supply store and the exact membership ID from the before observation.');
    const owner = await fixtureUser(value === 'South' ? 'reader' : 'bob');
    const ownerSession = await signIn(config, owner.email, owner.password);
    console.log(JSON.stringify(await removeMember(config, ownerSession.token, value, Number(other), 38)));
  }
  if (action === 'receipt') console.log(JSON.stringify(await command(config, sessions.a.token, 38, 'read_own_receipt', { p_store: value, p_key: other })));
  if (action !== 'inspect') console.log(JSON.stringify({ stage: 'after', observations: await observeStores(config, sessions) }));
}
