import { pathToFileURL } from 'node:url';
import { requestConfig, fixtureUser, signIn, command } from '../36-onboarding-repair/request.mjs';

export async function invitation(config, token, action, store, key, targetActor, expiresAt) {
  if (!['create', 'accept', 'cancel'].includes(action)) throw new Error('Choose create, accept or cancel.');
  const payload = { p_store: store, p_key: key };
  if (action === 'create') Object.assign(payload, { p_target_actor: targetActor, p_expires_at: expiresAt });
  return command(config, token, 37, action + '_invitation', payload);
}

export async function removeMember(config, token, store, membershipId, number = 37) {
  if (![37, 38].includes(number) || !Number.isSafeInteger(membershipId) || membershipId < 1) throw new Error('Supply the exact positive membership ID from lesson 37 or 38.');
  return command(config, token, number, 'remove_member', { p_store: store, p_membership_id: membershipId });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const config = requestConfig();
  const [alias, action, store = 'North', key, targetAlias, expiresAt] = process.argv.slice(2);
  if (!['list', 'create', 'accept', 'cancel', 'remove', 'read'].includes(action)) {
    throw new Error('Usage: request.mjs <alias> <list|create|accept|cancel|remove|read> [store] [key|membership-ID|resource] [target-alias] [ISO-deadline]');
  }
  const user = alias === 'anon' ? null : await fixtureUser(alias);
  const session = user ? await signIn(config, user.email, user.password) : null;
  let result;
  if (action === 'list') result = await command(config, session?.token, 37, 'my_invitations');
  else if (action === 'remove') result = await removeMember(config, session?.token, store, Number(key));
  else if (action === 'read') result = await command(config, session?.token, 37, 'read_resource', { p_store: store, p_resource_key: key });
  else {
    if (!key || (action === 'create' && (!targetAlias || !expiresAt))) throw new Error('Supply the same invitation key and, for creation, target alias and explicit ISO deadline.');
    const target = action === 'create' ? await fixtureUser(targetAlias) : null;
    result = await invitation(config, session?.token, action, store, key, target?.id, expiresAt);
  }
  console.log(JSON.stringify(result));
}
