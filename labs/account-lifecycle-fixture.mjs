import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { requestConfig } from './36-onboarding-repair/request.mjs';
import { requireDisposable, adminConnection } from './auth-fixture.mjs';

export { requireDisposable, adminConnection };

const labs = { 36: '36-onboarding-repair', 37: '37-membership-invitations', 38: '38-sessions-and-access' };
const aliases = ['alice', 'bob', 'reader', 'outsider'];

export async function manifest() {
  const data = JSON.parse(await readFile(process.env.COURSE_LIFECYCLE_MANIFEST || '.env.account-lifecycle.json', 'utf8'));
  if (data.url !== requestConfig().url) throw new Error('Lifecycle fixture manifest/project mismatch.');
  if (!aliases.every(alias => data.users[alias]?.id)) throw new Error('Complete lifecycle fixture provisioning first.');
  return data;
}

export async function provisionUsers() {
  requireDisposable();
  const config = requestConfig();
  const adminKey = process.env.COURSE_SUPABASE_ADMIN_KEY;
  if (!adminKey) throw new Error('Set COURSE_SUPABASE_ADMIN_KEY for fixture provisioning only.');
  const file = process.env.COURSE_LIFECYCLE_MANIFEST || '.env.account-lifecycle.json';
  let data;
  try { data = JSON.parse(await readFile(file, 'utf8')); } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    data = { url: config.url, run: randomBytes(8).toString('hex'), users: {} };
  }
  if (data.url !== config.url) throw new Error('Lifecycle fixture manifest/project mismatch.');
  for (const alias of aliases) {
    if (!data.users[alias]) {
      data.users[alias] = { email: 'lifecycle-' + data.run + '-' + alias + '@example.test', password: randomBytes(24).toString('base64url') };
    }
    const user = data.users[alias];
    if (user.id) continue;
    if (user.attempted) throw new Error('An earlier provisioning outcome for ' + alias + ' is uncertain. Reconcile that email in the disposable project and record its UUID before retrying.');
    user.attempted = true;
    await writeFile(file, JSON.stringify(data, null, 2), { mode: 0o600 });
    let response;
    try {
      response = await fetch(config.url + '/auth/v1/admin/users', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000),
        headers: { apikey: adminKey, Authorization: 'Bearer ' + adminKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user.email, password: user.password, email_confirm: true })
      });
    } catch {
      throw new Error('Provisioning outcome unknown for ' + alias + '; preserve and reconcile the private manifest.');
    }
    const body = await response.json();
    if (!response.ok || !body.id) throw new Error('Provisioning ' + alias + ' did not complete: HTTP ' + response.status + '. Reconcile before retrying.');
    user.id = body.id;
    await writeFile(file, JSON.stringify(data, null, 2), { mode: 0o600 });
  }
  return data;
}

export function historicalReceipt() {
  return { order_id: 1, accepted_sku: '17', accepted_description: 'Synthetic course item', quantity: 3, unit_price_paise: 2000, total_paise: '6000' };
}

export async function resetLab(client, number, users, solved = true) {
  requireDisposable();
  const lab = labs[number];
  if (!lab) throw new Error('Choose lesson 36, 37 or 38.');
  const ids = aliases.map(alias => users[alias].id);
  const matched = await client.query('SELECT count(*)::integer AS n FROM auth.users WHERE id = ANY($1::uuid[])', [ids]);
  if (matched.rows[0].n !== aliases.length) throw new Error('The SQL connection does not contain this fixture\'s Auth users.');
  await client.query(await readFile(new URL('./' + lab + '/setup.sql', import.meta.url), 'utf8'));
  if (solved) await client.query(await readFile(new URL('./' + lab + '/solution.sql', import.meta.url), 'utf8'));
  await client.query('BEGIN');
  try {
    if (number === 36) {
      await client.query("INSERT INTO course_auth36_api.profiles VALUES($1,'Bob')", [users.bob.id]);
      await client.query("INSERT INTO course_auth36_private.memberships VALUES('North',$1,true)", [users.bob.id]);
    } else {
      const prefix = 'course_auth' + number + '_private.';
      await client.query('INSERT INTO ' + prefix + "stores VALUES('North',$1),('South',$2)", [users.bob.id, users.reader.id]);
      await client.query('INSERT INTO ' + prefix + "memberships(store,actor,active) VALUES('South',$1,true)", [users.alice.id]);
      if (number === 37) await client.query("INSERT INTO course_auth37_private.resources VALUES('North','stock-report','North stock: synthetic fixture')");
      else {
        await client.query("INSERT INTO course_auth38_private.memberships(store,actor,active) VALUES('North',$1,true)", [users.alice.id]);
        await client.query("INSERT INTO course_auth38_private.receipts VALUES('North',$1,'accepted-before-removal',$2)", [users.alice.id, historicalReceipt()]);
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

export async function transferLab(client, number, users) {
  requireDisposable();
  if (!labs[number]) throw new Error('Choose lesson 36, 37 or 38.');
  await client.query('BEGIN');
  try {
    for (const alias of aliases) await client.query("SELECT set_config($1,$2,true)", ['course.lifecycle_' + alias, users[alias].id]);
    await client.query(await readFile(new URL('./' + labs[number] + '/transfer.sql', import.meta.url), 'utf8'));
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const action = process.argv[2];
  if (action === 'users') {
    await provisionUsers();
    console.log('Administratively confirmed lifecycle fixtures recorded in the private manifest; no mail delivery tested.');
  } else if (['reset', 'transfer'].includes(action)) {
    const number = Number(process.argv[3]);
    if (!labs[number]) throw new Error('Choose lesson 36, 37 or 38.');
    const data = await manifest();
    const client = await adminConnection();
    try {
      await resetLab(client, number, data.users, process.argv[4] !== '--unsolved');
      if (action === 'transfer') await transferLab(client, number, data.users);
    } finally { await client.end(); }
    console.log('Requested lifecycle fixture prepared.');
  } else throw new Error('Usage: account-lifecycle-fixture.mjs users | reset <36|37|38> [--unsolved] | transfer <36|37|38>');
}
