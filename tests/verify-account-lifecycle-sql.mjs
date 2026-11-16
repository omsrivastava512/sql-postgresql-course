import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { resetLab, transferLab, historicalReceipt } from '../labs/account-lifecycle-fixture.mjs';

const db = new PGlite();
const users = Object.fromEntries(['alice', 'bob', 'reader', 'outsider'].map((alias, i) => [alias, '00000000-0000-0000-0000-' + String(i + 1).padStart(12, '0')]));
const stems = { 36: 'onboarding-repair', 37: 'membership-invitations', 38: 'sessions-and-access' };
let checks = 0;

function equal(actual, expected) {
  assert.deepEqual(actual, expected);
  checks++;
}

async function rows(sql, expected, parameters) {
  equal((await db.query(sql, parameters)).rows, expected);
}

async function denied(sql, code, detail, parameters) {
  await assert.rejects(db.query(sql, parameters), error => error.code === code && (!detail || error.detail === detail));
  checks++;
}

async function actor(alias, action) {
  await db.exec('SET ROLE ' + (alias ? 'authenticated' : 'anon'));
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [alias ? users[alias] : '']);
  try { return await action(); }
  finally {
    await db.exec('RESET ROLE');
    await db.exec("SELECT set_config('request.jwt.claim.sub','',false)");
  }
}

async function rpc(number, name, argumentsSql = '', parameters) {
  return (await db.query('SELECT course_auth' + number + '_api.' + name + '(' + argumentsSql + ') AS result', parameters)).rows[0].result;
}

async function install(number) {
  for (let attempt = 0; attempt < 2; attempt++) {
    for (const file of ['setup.sql', 'solution.sql']) {
      await db.exec(await readFile(new URL('../labs/' + number + '-' + stems[number] + '/' + file, import.meta.url), 'utf8'));
    }
  }
}

try {
  console.log('SQL-only lifecycle fixtures: synthetic users and claim context; no Auth, HTTP, mail, logout or concurrent-session evidence.');
  console.log((await db.query('SELECT version() AS version')).rows[0].version);
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO anon,authenticated;
    ALTER DEFAULT PRIVILEGES GRANT ALL ON TABLES TO anon,authenticated;
    ALTER DEFAULT PRIVILEGES GRANT ALL ON SEQUENCES TO anon,authenticated;
    ALTER DEFAULT PRIVILEGES GRANT EXECUTE ON FUNCTIONS TO anon,authenticated;`);
  for (const id of Object.values(users)) await db.query('INSERT INTO auth.users VALUES($1)', [id]);
  await install(36);
  await actor('alice', async () => {
    equal(await rpc(36, 'repair_profile'), { actor: users.alice, display_name: null });
    await db.exec("UPDATE course_auth36_api.profiles SET display_name='Alice'");
    equal(await rpc(36, 'repair_profile'), { actor: users.alice, display_name: 'Alice' });
    equal(await rpc(36, 'my_stores'), []);
    await denied("UPDATE course_auth36_api.profiles SET display_name=' '", '23514');
    await denied('UPDATE course_auth36_api.profiles SET actor=$1', '42501', null, [users.bob]);
    await denied('INSERT INTO course_auth36_api.profiles VALUES($1,NULL)', '42501', null, [users.bob]);
  });
  await actor('outsider', () => rows('UPDATE course_auth36_api.profiles SET display_name=\'Intruder\' RETURNING actor', []));
  await actor(null, () => denied('SELECT course_auth36_api.repair_profile()', '42501'));
  await db.query("INSERT INTO course_auth36_private.memberships VALUES('North',$1,true)", [users.alice]);
  await db.exec('DELETE FROM course_auth36_api.profiles');
  await actor('alice', async () => {
    equal(await rpc(36, 'my_stores'), ['North']);
    equal(await rpc(36, 'repair_profile'), { actor: users.alice, display_name: null });
    equal(await rpc(36, 'my_stores'), ['North']);
  });
  await rows('SELECT count(*)::int AS n FROM auth.users', [{ n: 4 }]);
  await db.query('DELETE FROM course_auth36_api.profiles WHERE actor=$1', [users.alice]);
  await db.exec(`CREATE FUNCTION pg_temp.fail_profile() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Controlled profile failure'; END $$;
    CREATE TRIGGER controlled_failure BEFORE INSERT ON course_auth36_api.profiles FOR EACH ROW EXECUTE FUNCTION pg_temp.fail_profile();`);
  await actor('alice', () => denied('SELECT course_auth36_api.repair_profile()', 'P0001'));
  await rows('SELECT count(*)::int AS n FROM auth.users WHERE id=$1', [{ n: 1 }], [users.alice]);
  await rows('SELECT count(*)::int AS n FROM course_auth36_api.profiles WHERE actor=$1', [{ n: 0 }], [users.alice]);
  await rows('SELECT active FROM course_auth36_private.memberships WHERE actor=$1', [{ active: true }], [users.alice]);
  await db.exec(`DROP TRIGGER controlled_failure ON course_auth36_api.profiles;
    CREATE TEMP TABLE synthetic_accounts(id integer PRIMARY KEY);
    CREATE TEMP TABLE synthetic_profiles(id integer PRIMARY KEY REFERENCES synthetic_accounts);
    CREATE FUNCTION pg_temp.fail_signup() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO pg_temp.synthetic_profiles VALUES(NEW.id); RAISE EXCEPTION 'Controlled signup failure'; END $$;
    CREATE TRIGGER synchronous_profile AFTER INSERT ON synthetic_accounts FOR EACH ROW EXECUTE FUNCTION pg_temp.fail_signup();`);
  await denied('INSERT INTO synthetic_accounts VALUES(1)', 'P0001');
  await rows('SELECT count(*)::int AS n FROM synthetic_accounts', [{ n: 0 }]);
  await rows('SELECT count(*)::int AS n FROM synthetic_profiles', [{ n: 0 }]);

  await install(37);
  await db.query("INSERT INTO course_auth37_private.stores VALUES('North',$1),('South',$2)", [users.bob, users.reader]);
  await db.query("INSERT INTO course_auth37_private.memberships(store,actor,active) VALUES('South',$1,true)", [users.alice]);
  await db.exec("INSERT INTO course_auth37_private.resources VALUES('North','stock-report','North stock')");
  const deadline = '2099-01-01T00:00:00Z';
  const invite = key => actor('bob', () => rpc(37, 'create_invitation', "'North',$1,$2,$3", [key, users.alice, deadline]));
  const accept = key => actor('alice', () => rpc(37, 'accept_invitation', "'North',$1", [key]));
  const first = await invite('join-1');
  equal(await invite('join-1'), first);
  await actor('reader', () => denied("SELECT course_auth37_api.create_invitation('North','unauthorized',$1,$2)", '42501', null, [users.alice, deadline]));
  await actor('outsider', () => denied("SELECT course_auth37_api.cancel_invitation('North','join-1')", '42501'));
  await actor(null, () => denied("SELECT course_auth37_api.accept_invitation('North','join-1')", '42501'));
  await actor('bob', async () => {
    for (const key of [null, '', ' padded ']) await denied("SELECT course_auth37_api.create_invitation('North',$1,$2,$3)", '22023', null, [key, users.alice, deadline]);
    for (const expiry of [null, 'infinity', '-infinity', '2000-01-01']) await denied("SELECT course_auth37_api.create_invitation('North','bad-expiry',$1,$2)", '22023', null, [users.alice, expiry]);
    await denied("SELECT course_auth37_api.create_invitation('North','join-1',$1,'2098-01-01')", 'P0001', 'invitation_payload_conflict', [users.alice]);
    await denied("SELECT course_auth37_api.cancel_invitation('North','missing')", 'P0002');
  });
  await invite('cancel-me');
  const cancelled = await actor('bob', () => rpc(37, 'cancel_invitation', "'North','cancel-me'"));
  equal(await actor('bob', () => rpc(37, 'cancel_invitation', "'North','cancel-me'")), cancelled);
  await actor('alice', () => denied("SELECT course_auth37_api.accept_invitation('North','cancel-me')", 'P0001', 'invitation_cancelled'));
  await invite('expired');
  await db.exec("UPDATE course_auth37_private.invitations SET created_at='1999-01-01',expires_at='2000-01-01' WHERE request_key='expired'");
  await actor('alice', () => denied("SELECT course_auth37_api.accept_invitation('North','expired')", 'P0001', 'invitation_expired'));
  equal((await actor('bob', () => rpc(37, 'create_invitation', "'North','expired',$1,'2000-01-01'", [users.alice]))).state, 'pending');
  await actor('alice', () => denied("SELECT course_auth37_api.accept_invitation('North','missing')", '42501'));
  await db.exec(`CREATE TRIGGER controlled_acceptance_failure BEFORE UPDATE ON course_auth37_private.invitations
    FOR EACH ROW WHEN (NEW.state = 'accepted') EXECUTE FUNCTION pg_temp.fail_profile();`);
  await actor('alice', () => denied("SELECT course_auth37_api.accept_invitation('North','join-1')", 'P0001'));
  await rows("SELECT count(*)::int AS n FROM course_auth37_private.memberships WHERE store='North'", [{ n: 0 }]);
  await rows("SELECT state,accepted_membership_id FROM course_auth37_private.invitations WHERE request_key='join-1'", [{ state: 'pending', accepted_membership_id: null }]);
  await db.exec('DROP TRIGGER controlled_acceptance_failure ON course_auth37_private.invitations');
  await actor('bob', () => denied("SELECT course_auth37_api.create_invitation('North','join-1',$1,$2)", 'P0001', 'invitation_payload_conflict', [users.outsider, deadline]));
  await actor('outsider', () => denied("SELECT course_auth37_api.accept_invitation('North','join-1')", '42501'));
  await invite('pending-before-removal');
  const accepted = await accept('join-1');
  equal(accepted.state, 'accepted');
  equal(accepted.membership_active, true);
  equal(await accept('join-1'), accepted);
  await db.exec("UPDATE course_auth37_private.invitations SET created_at='1999-01-01',expires_at='2000-01-01' WHERE request_key='join-1'");
  equal((await accept('join-1')).accepted_membership_id, accepted.accepted_membership_id);
  await actor('alice', () => denied("SELECT course_auth37_api.read_resource('North','stock-report')", '42501'));
  await actor('bob', () => denied("SELECT course_auth37_api.read_resource('North','stock-report')", '42501'));
  await actor('bob', () => denied("SELECT course_auth37_api.cancel_invitation('North','join-1')", 'P0001', 'invitation_accepted'));
  await db.query("INSERT INTO course_auth37_private.grants VALUES('North',$1,'stock-report')", [accepted.accepted_membership_id]);
  await actor('alice', async () => {
    equal(await rpc(37, 'read_resource', "'North','stock-report'"), { store: 'North', resource_key: 'stock-report', body: 'North stock' });
    await denied("SELECT course_auth37_api.accept_invitation('North','pending-before-removal')", 'P0001', 'already_member');
  });
  const removed = await actor('bob', () => rpc(37, 'remove_member', "'North',$1", [accepted.accepted_membership_id]));
  equal((await accept('join-1')).membership_active, false);
  await actor('alice', () => denied("SELECT course_auth37_api.accept_invitation('North','pending-before-removal')", 'P0001', 'invitation_cancelled'));
  const newInvite = await invite('join-2');
  equal(newInvite.state, 'pending');
  equal(await actor('bob', () => rpc(37, 'remove_member', "'North',$1", [accepted.accepted_membership_id])), removed);
  const rejoined = await accept('join-2');
  equal(rejoined.membership_active, true);
  equal(rejoined.accepted_membership_id !== accepted.accepted_membership_id, true);
  equal(await actor('bob', () => rpc(37, 'remove_member', "'North',$1", [accepted.accepted_membership_id])), removed);
  await actor('alice', () => denied("SELECT course_auth37_api.read_resource('North','stock-report')", '42501'));
  await rows('SELECT count(*)::int AS n FROM course_auth37_private.grants', [{ n: 1 }]);
  await db.query("INSERT INTO course_auth37_private.grants VALUES('North',$1,'stock-report')", [rejoined.accepted_membership_id]);
  equal(await actor('bob', () => rpc(37, 'remove_member', "'North',$1", [accepted.accepted_membership_id])), removed);
  equal((await actor('alice', () => rpc(37, 'read_resource', "'North','stock-report'"))).body, 'North stock');
  await rows('SELECT count(*)::int AS n FROM course_auth37_private.grants WHERE membership_id=$1', [{ n: 1 }], [accepted.accepted_membership_id]);
  await rows("SELECT active FROM course_auth37_private.memberships WHERE store='South'", [{ active: true }]);
  const southId = (await db.query("SELECT id FROM course_auth37_private.memberships WHERE store='South'")).rows[0].id;
  await denied("INSERT INTO course_auth37_private.grants VALUES('North',$1,'stock-report')", '23503', null, [southId]);
  await denied("UPDATE course_auth37_private.invitations SET accepted_membership_id=$1 WHERE request_key='join-1'", '23503', null, [southId]);
  await actor('bob', () => denied("SELECT course_auth37_api.remove_member('North',$1)", 'P0002', null, [southId]));
  await actor('alice', async () => {
    await denied('DELETE FROM course_auth37_private.grants', '42501');
    await denied("UPDATE course_auth37_private.memberships SET active=true,removed_at=NULL", '42501');
  });
  await actor('outsider', () => equalPromise(rpc(37, 'my_invitations'), []));

  await install(38);
  await db.query("INSERT INTO course_auth38_private.stores VALUES('North',$1),('South',$2)", [users.bob, users.reader]);
  await db.query("INSERT INTO course_auth38_private.memberships(store,actor,active) VALUES('North',$1,true),('South',$1,true)", [users.alice]);
  await db.query("INSERT INTO course_auth38_private.receipts VALUES('North',$1,'accepted',$2)", [users.alice, { total_paise: '6000' }]);
  const north = await actor('alice', () => rpc(38, 'read_store', "'North'"));
  equal(north.actor, users.alice);
  for (const [number, signature, expression] of [
    [37, 'read_resource(text,text)', "read_resource('North','stock-report')"],
    [38, 'read_store(text)', "read_store('North')"]
  ]) {
    await actor('alice', async () => {
      await db.exec('BEGIN READ ONLY');
      try { await denied('SELECT course_auth' + number + '_api.' + expression, '25006'); }
      finally { await db.exec('ROLLBACK'); }
    });
    await db.exec('ALTER FUNCTION course_auth' + number + '_api.' + signature + ' STABLE');
    try { await actor('alice', () => denied('SELECT course_auth' + number + '_api.' + expression, '0A000')); }
    finally { await db.exec('ALTER FUNCTION course_auth' + number + '_api.' + signature + ' VOLATILE'); }
  }
  await actor(null, () => denied("SELECT course_auth38_api.read_store('North')", '42501'));
  await actor('bob', () => denied("SELECT course_auth38_api.read_store('North')", '42501'));
  await actor('alice', async () => {
    equal(await rpc(38, 'read_own_receipt', "'North','accepted'"), { total_paise: '6000' });
    equal(await rpc(38, 'read_own_receipt', "'North','missing'"), null);
    await denied("SELECT course_auth38_api.remove_member('North',1)", '42501');
  });
  const removal = await actor('bob', () => rpc(38, 'remove_member', "'North',$1", [north.membership_id]));
  equal(await actor('bob', () => rpc(38, 'remove_member', "'North',$1", [north.membership_id])), removal);
  await actor('alice', async () => {
    await denied("SELECT course_auth38_api.read_store('North')", '42501');
    await denied("SELECT course_auth38_api.read_own_receipt('North','accepted')", '42501');
    equal((await rpc(38, 'read_store', "'South'")).actor, users.alice);
    await denied('DELETE FROM course_auth38_private.receipts', '42501');
    await denied('UPDATE course_auth38_private.memberships SET active=true,removed_at=NULL', '42501');
  });
  await rows('SELECT receipt FROM course_auth38_private.receipts', [{ receipt: { total_paise: '6000' } }]);
  const previousDisposable = process.env.COURSE_AUTH_DISPOSABLE;
  process.env.COURSE_AUTH_DISPOSABLE = 'yes';
  const fixtureUsers = Object.fromEntries(Object.entries(users).map(([alias, id]) => [alias, { id }]));
  const client = { query: async (sql, parameters) => parameters ? db.query(sql, parameters) : (await db.exec(sql)).at(-1) };
  try {
    for (const number of [36, 37, 38]) {
      await resetLab(client, number, fixtureUsers);
      if (number === 36) {
        await actor('alice', async () => {
          equal(await rpc(36, 'my_stores'), []);
          await rows('SELECT actor FROM course_auth36_api.profiles', []);
        });
      }
      if (number === 38) await rows('SELECT receipt FROM course_auth38_private.receipts', [{ receipt: historicalReceipt() }]);
      await transferLab(client, number, fixtureUsers);
    }
    await actor('alice', async () => {
      equal(await rpc(36, 'repair_profile'), { actor: users.alice, display_name: null });
      equal(await rpc(36, 'my_stores'), []);
      await rows("UPDATE course_auth36_api.profiles SET display_name='Changed' WHERE actor=$1 RETURNING actor", [], [users.bob]);
      equal((await rpc(37, 'read_resource', "'Museum','confidential-file'")).body, 'Synthetic guest research notes');
    });
    const guestId = (await db.query("SELECT id FROM course_auth37_private.memberships WHERE store='Museum'")).rows[0].id;
    await actor('bob', async () => {
      await rpc(37, 'remove_member', "'Museum',$1", [guestId]);
      await rpc(37, 'create_invitation', "'Museum','returning-guest',$1,$2", [users.alice, deadline]);
    });
    await actor('alice', async () => {
      const result = await rpc(37, 'accept_invitation', "'Museum','returning-guest'");
      equal(result.accepted_membership_id !== guestId, true);
      await denied("SELECT course_auth37_api.read_resource('Museum','confidential-file')", '42501');
    });
    await rows('SELECT count(*)::int AS n FROM course_auth37_private.grants WHERE membership_id=$1', [{ n: 1 }], [guestId]);
    const project = await actor('alice', () => rpc(38, 'read_store', "'ProjectA'"));
    await actor('bob', () => rpc(38, 'remove_member', "'ProjectA',$1", [project.membership_id]));
    await actor('alice', async () => {
      await denied("SELECT course_auth38_api.read_store('ProjectA')", '42501');
      equal((await rpc(38, 'read_store', "'ProjectB'")).actor, users.alice);
    });
    await rows('SELECT receipt FROM course_auth38_private.receipts', [{ receipt: { project: 'ProjectA', actor: users.alice, submission: 'submitted-work', hours: 6 } }]);
  } finally {
    if (previousDisposable === undefined) delete process.env.COURSE_AUTH_DISPOSABLE; else process.env.COURSE_AUTH_DISPOSABLE = previousDisposable;
  }
  console.log('PASS ' + checks + ' bounded SQL assertions.');
} finally {
  await db.close();
}

async function equalPromise(promise, expected) {
  equal(await promise, expected);
}
