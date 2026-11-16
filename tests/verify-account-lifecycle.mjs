import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { setTimeout } from 'node:timers/promises';
import { requestConfig, signIn, signUp, signOut, confirmSignup, privateInput, providerRequest, dataRequest, command } from '../labs/36-onboarding-repair/request.mjs';
import { invitation, removeMember } from '../labs/37-membership-invitations/request.mjs';
import { twoSessions, observeStores } from '../labs/38-sessions-and-access/request.mjs';
import { manifest, adminConnection, resetLab, transferLab, historicalReceipt } from '../labs/account-lifecycle-fixture.mjs';

const config = requestConfig();
const data = await manifest();
const runtime = JSON.parse(await readFile(process.env.COURSE_LIFECYCLE_RUNTIME_FILE || '.env.account-lifecycle-runtime.json', 'utf8'));
if (![runtime.authVersion, runtime.dataApiVersion].every(value => typeof value === 'string' && value.length > 0 && !value.startsWith('RECORD_')) || runtime.emailConfirmation !== true || runtime.otpExpirySeconds !== 60 || runtime.sessionEnforcement !== false) {
  throw new Error('Record the deployed Auth/API versions, confirmation settings and JWT-only session path in the private runtime record described in the environment guide.');
}
if (process.argv.includes('--mail') && runtime.capturedMail !== true) throw new Error('The --mail run requires a designated captured-mail environment.');
const leeway = Number(process.env.COURSE_JWT_LEEWAY_SECONDS);
if (!process.env.COURSE_JWT_LEEWAY_SECONDS || !Number.isFinite(leeway) || leeway < 0 || leeway > 60) {
  throw new Error('Record the runtime verifier leeway, then set COURSE_JWT_LEEWAY_SECONDS between 0 and 60.');
}
const report = { environment: {}, cases: [] };
const sessions = {};
let admin;
let currentCase = 'setup';
let assertions = 0;

function equal(actual, expected) {
  assert.deepEqual(actual, expected);
  assertions++;
}

async function run(ids, action, evidence = 'Auth/API and scoped administrator observations') {
  currentCase = Array.isArray(ids) ? ids.join(',') : ids;
  await action();
  for (const id of Array.isArray(ids) ? ids : [ids]) report.cases.push({ id, status: 'passed', evidence });
  console.log('PASS ' + currentCase);
}

async function login(alias) {
  const user = data.users[alias];
  const session = await signIn(config, user.email, user.password);
  equal(session.actor, user.id);
  return session;
}

async function loginAll() {
  for (const alias of ['alice', 'bob', 'reader', 'outsider']) sessions[alias] = await login(alias);
}

function rpc(number, alias, name, payload = {}) {
  return command(config, sessions[alias]?.token, number, name, payload);
}

function request(number, alias, resource, options) {
  return dataRequest(config, sessions[alias]?.token, 'course_auth' + number + '_api', resource, options);
}

async function rejects(action, code, detail) {
  await assert.rejects(action, error => error.code === code && (detail === undefined || error.detail === detail));
  assertions++;
}

async function reset(number) {
  await resetLab(admin, number, data.users);
  await loginAll();
  const until = Date.now() + 15000;
  while (Date.now() < until) {
    const result = number === 36 ? await request(36, 'bob', 'profiles?select=actor')
      : await request(number, 'alice', 'rpc/' + (number === 37 ? 'my_invitations' : 'read_store'), { method: 'POST', body: number === 38 ? { p_store: 'North' } : {} });
    if (result.status === 200) return;
    if (!['PGRST202', 'PGRST205', 'PGRST106'].includes(result.body?.code)) throw new Error('Unexpected API readiness response.');
    await setTimeout(100);
  }
  throw new Error('Lifecycle API schema did not become ready.');
}

async function count(table, where = '', parameters = []) {
  return (await admin.query('SELECT count(*)::int AS n FROM ' + table + (where ? ' WHERE ' + where : ''), parameters)).rows[0].n;
}

function future(seconds = 300) {
  return new Date(Date.now() + seconds * 1000).toISOString();
}

function create(key, deadline = future(), target = data.users.alice.id, store = 'North') {
  return invitation(config, sessions.bob.token, 'create', store, key, target, deadline);
}

function accept(key, store = 'North') {
  return invitation(config, sessions.alice.token, 'accept', store, key);
}

function cancel(key) {
  return invitation(config, sessions.bob.token, 'cancel', 'North', key);
}

async function sqlFailure(number, table, action) {
  const schema = 'course_auth' + number + '_private';
  await admin.query('CREATE FUNCTION ' + schema + ".controlled_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Controlled fixture failure'; END $$");
  await admin.query('CREATE TRIGGER controlled_failure BEFORE ' + (number === 36 ? 'INSERT' : 'UPDATE') + ' ON ' + table + ' FOR EACH ROW EXECUTE FUNCTION ' + schema + '.controlled_failure()');
  try { await action(); }
  finally {
    await admin.query('DROP TRIGGER controlled_failure ON ' + table);
    await admin.query('DROP FUNCTION ' + schema + '.controlled_failure()');
  }
}

async function onboarding() {
  await reset(36);
  await run('OB1', async () => {
    equal((await request(36, 'alice', 'profiles?select=actor')).body, []);
    const profile = await rpc(36, 'alice', 'repair_profile');
    equal(profile, { actor: data.users.alice.id, display_name: null });
    equal(await rpc(36, 'alice', 'repair_profile'), profile);
    equal(await count('auth.users', 'id=$1', [data.users.alice.id]), 1);
    equal(await count('course_auth36_api.profiles', 'actor=$1', [data.users.alice.id]), 1);
    equal(await rpc(36, 'alice', 'my_stores'), []);
  });
  await run('OB2', async () => {
    const changed = await request(36, 'alice', 'profiles?select=actor,display_name', { method: 'PATCH', body: { display_name: 'Alice' }, representation: true });
    equal(changed.status, 200);
    equal(changed.body, [{ actor: data.users.alice.id, display_name: 'Alice' }]);
    equal((await rpc(36, 'alice', 'repair_profile')).display_name, 'Alice');
    equal(await rpc(36, 'alice', 'my_stores'), []);
  });
  await run('OB3', async () => {
    await admin.query('DELETE FROM course_auth36_api.profiles WHERE actor=$1', [data.users.alice.id]);
    await sqlFailure(36, 'course_auth36_api.profiles', async () => {
      await rejects(() => rpc(36, 'alice', 'repair_profile'), 'P0001');
      equal(await count('auth.users', 'id=$1', [data.users.alice.id]), 1);
      equal(await count('course_auth36_api.profiles', 'actor=$1', [data.users.alice.id]), 0);
      equal(await count('course_auth36_private.memberships', 'actor=$1', [data.users.alice.id]), 0);
    });
  });
  await run('OB4', () => import('./verify-account-lifecycle-sql.mjs'), 'Synthetic SQL trigger rollback only; no managed Auth trigger installed');
  await run('OB5', async () => {
    await admin.query("INSERT INTO course_auth36_private.memberships VALUES('North',$1,true)", [data.users.alice.id]);
    const before = (await admin.query('SELECT * FROM course_auth36_private.memberships WHERE actor=$1', [data.users.alice.id])).rows;
    equal(await rpc(36, 'alice', 'my_stores'), ['North']);
    await rpc(36, 'alice', 'repair_profile');
    equal((await admin.query('SELECT * FROM course_auth36_private.memberships WHERE actor=$1', [data.users.alice.id])).rows, before);
  });
  await run(['OB6', 'OB11'], async () => {
    const before = (await admin.query('SELECT * FROM course_auth36_api.profiles ORDER BY actor')).rows;
    equal((await request(36, 'outsider', 'profiles?actor=eq.' + data.users.alice.id, { method: 'PATCH', body: { display_name: 'admin' }, representation: true })).body, []);
    equal((await request(36, 'outsider', 'profiles', { method: 'POST', body: { actor: data.users.outsider.id, display_name: 'admin' } })).body.code, '42501');
    equal((await request(36, 'alice', 'profiles', { method: 'PATCH', body: { actor: data.users.bob.id } })).body.code, '42501');
    for (const displayName of [' ', ' padded ', 'x'.repeat(81)]) equal((await request(36, 'alice', 'profiles', { method: 'PATCH', body: { display_name: displayName } })).body.code, '23514');
    await rejects(() => rpc(36, 'anon', 'repair_profile'), '42501');
    await providerRequest(config, 'user', { data: { course_admin: true, course_store: 'North' } }, sessions.outsider.token);
    sessions.outsider = await login('outsider');
    equal(await rpc(36, 'outsider', 'my_stores'), []);
    equal((await admin.query('SELECT * FROM course_auth36_api.profiles ORDER BY actor')).rows, before);
    equal(await count('course_auth36_private.memberships', 'actor=$1', [data.users.outsider.id]), 0);
  });
  await run('OB12', async () => {
    await reset(36);
    await transferLab(admin, 36, data.users);
    equal((await rpc(36, 'alice', 'repair_profile')).actor, data.users.alice.id);
    equal(await rpc(36, 'alice', 'my_stores'), []);
    equal((await request(36, 'alice', 'profiles?actor=eq.' + data.users.bob.id, { method: 'PATCH', body: { display_name: 'wrong' }, representation: true })).body, []);
  }, 'Reference SQL/API transfer; unaided reader attempt remains pending');
}

async function invitations() {
  await reset(37);
  const deadline = future();
  let original;
  let accepted;
  await run('IN1', async () => {
    original = await create('I1', deadline);
    equal(await create('I1', deadline), original);
    equal(original.state, 'pending');
    equal(await count('course_auth37_private.memberships', "store='North'"), 0);
  });
  await run('IN2', async () => {
    await rejects(() => create('I1', deadline, data.users.outsider.id), 'P0001', 'invitation_payload_conflict');
    await rejects(() => create('I1', future(600)), 'P0001', 'invitation_payload_conflict');
    equal(await create('I1', deadline), original);
  });
  await run('IN3', async () => {
    for (const alias of ['outsider', 'reader']) {
      await rejects(() => invitation(config, sessions[alias].token, 'create', 'North', 'unauthorized', data.users.alice.id, deadline), '42501');
      await rejects(() => invitation(config, sessions[alias].token, 'cancel', 'North', 'I1'), '42501');
    }
    equal(await count('course_auth37_private.invitations'), 1);
  });
  await run('IN4', async () => {
    for (const alias of ['outsider', 'anon']) await rejects(() => invitation(config, sessions[alias]?.token, 'accept', 'North', 'I1'), '42501');
    equal(await count('course_auth37_private.memberships', "store='North'"), 0);
  });
  await run('IN8', async () => {
    await create('cancelled');
    const result = await cancel('cancelled');
    equal(await cancel('cancelled'), result);
    await rejects(() => accept('cancelled'), 'P0001', 'invitation_cancelled');
  });
  await run('IN6', async () => {
    await create('expired');
    await admin.query("UPDATE course_auth37_private.invitations SET created_at=clock_timestamp()-interval '2 seconds',expires_at=clock_timestamp()-interval '1 second' WHERE request_key='expired'");
    await rejects(() => accept('expired'), 'P0001', 'invitation_expired');
    equal(await count('course_auth37_private.memberships', "store='North'"), 0);
  });
  await run('IN5', async () => {
    await create('pending-before-removal');
    accepted = await accept('I1');
    equal(await accept('I1'), accepted);
    equal(accepted.membership_active, true);
    equal(await count('course_auth37_private.memberships', "store='North' AND active"), 1);
    await rejects(() => rpc(37, 'alice', 'read_resource', { p_store: 'North', p_resource_key: 'stock-report' }), '42501');
  });
  await run('IN9', () => rejects(() => cancel('I1'), 'P0001', 'invitation_accepted'));
  await run('IN16', async () => {
    await admin.query('BEGIN');
    try {
      await admin.query("SELECT store FROM course_auth37_private.stores WHERE store='North' FOR UPDATE");
      await admin.query("INSERT INTO course_auth37_private.grants VALUES('North',$1,'stock-report')", [accepted.accepted_membership_id]);
      await admin.query('COMMIT');
    } catch (error) { await admin.query('ROLLBACK'); throw error; }
    equal((await rpc(37, 'alice', 'read_resource', { p_store: 'North', p_resource_key: 'stock-report' })).store, 'North');
    await removeMember(config, sessions.bob.token, 'North', accepted.accepted_membership_id);
    equal((await accept('I1')).membership_active, false);
    await rejects(() => accept('pending-before-removal'), 'P0001', 'invitation_cancelled');
    await rejects(() => rpc(37, 'alice', 'read_resource', { p_store: 'North', p_resource_key: 'stock-report' }), '42501');
    equal(await count('course_auth37_private.grants'), 1);
    equal(await count('course_auth37_private.memberships', "store='South' AND active"), 1);
  });
  await run(['IN17', 'IN19'], async () => {
    const removed = await removeMember(config, sessions.bob.token, 'North', accepted.accepted_membership_id);
    await create('I2');
    equal(await removeMember(config, sessions.bob.token, 'North', accepted.accepted_membership_id), removed);
    const second = await accept('I2');
    equal(second.accepted_membership_id !== accepted.accepted_membership_id, true);
    equal(await removeMember(config, sessions.bob.token, 'North', accepted.accepted_membership_id), removed);
    equal((await accept('I2')).membership_active, true);
    await rejects(() => rpc(37, 'alice', 'read_resource', { p_store: 'North', p_resource_key: 'stock-report' }), '42501');
    await admin.query('BEGIN');
    try {
      await admin.query("SELECT store FROM course_auth37_private.stores WHERE store='North' FOR UPDATE");
      await admin.query("INSERT INTO course_auth37_private.grants VALUES('North',$1,'stock-report')", [second.accepted_membership_id]);
      await admin.query('COMMIT');
    } catch (error) { await admin.query('ROLLBACK'); throw error; }
    equal(await removeMember(config, sessions.bob.token, 'North', accepted.accepted_membership_id), removed);
    equal((await rpc(37, 'alice', 'read_resource', { p_store: 'North', p_resource_key: 'stock-report' })).store, 'North');
    equal(await count('course_auth37_private.grants', 'membership_id=$1', [accepted.accepted_membership_id]), 1);
  });
  await run('IN20', async () => {
    const south = (await admin.query("SELECT id FROM course_auth37_private.memberships WHERE store='South'")).rows[0].id;
    await rejects(() => admin.query("INSERT INTO course_auth37_private.grants VALUES('North',$1,'stock-report')", [south]), '23503');
    await rejects(() => admin.query("INSERT INTO course_auth37_private.grants VALUES('South',$1,'stock-report')", [south]), '23503');
    for (const table of ['memberships', 'invitations', 'grants']) {
      const result = await dataRequest(config, sessions.alice.token, 'course_auth37_private', table, { method: 'DELETE' });
      equal(result.status >= 400, true);
    }
  });
  await run('IN21', async () => {
    await reset(37);
    await create('suppressed');
    await accept('suppressed');
    const stored = (await admin.query("SELECT accepted_membership_id FROM course_auth37_private.invitations WHERE request_key='suppressed'")).rows[0];
    equal((await accept('suppressed')).accepted_membership_id, stored.accepted_membership_id);
    equal(await count('course_auth37_private.memberships', "store='North'"), 1);
    await create('cancel-suppressed', future(), data.users.outsider.id);
    await cancel('cancel-suppressed');
    const before = (await admin.query("SELECT cancelled_at FROM course_auth37_private.invitations WHERE request_key='cancel-suppressed'")).rows;
    equal((await cancel('cancel-suppressed')).state, 'cancelled');
    equal((await admin.query("SELECT cancelled_at FROM course_auth37_private.invitations WHERE request_key='cancel-suppressed'")).rows, before);
  }, 'Committed response deliberately discarded by controller; no network-outage simulation claim');
  await run('IN22', async () => {
    await reset(37);
    await transferLab(admin, 37, data.users);
    const old = (await admin.query("SELECT id FROM course_auth37_private.memberships WHERE store='Museum'")).rows[0].id;
    await removeMember(config, sessions.bob.token, 'Museum', old);
    await create('guest-return', future(), data.users.alice.id, 'Museum');
    const next = await accept('guest-return', 'Museum');
    equal(next.accepted_membership_id !== old, true);
    await rejects(() => rpc(37, 'alice', 'read_resource', { p_store: 'Museum', p_resource_key: 'confidential-file' }), '42501');
    equal(await count('course_auth37_private.grants', 'membership_id=$1', [old]), 1);
  }, 'Reference SQL/API transfer; unaided reader attempt remains pending');
}

async function nativeCases() {
  const a = await adminConnection();
  let b;
  let aPid;
  let bPid;
  let observerPid;
  const acceptSql = "SELECT course_auth37_api.accept_invitation('North',$1) AS result";
  const cancelSql = "SELECT course_auth37_api.cancel_invitation('North',$1) AS result";
  const removeSql = number => 'SELECT course_auth' + number + "_api.remove_member('North',$1) AS result";
  const readSql = "SELECT course_auth38_api.read_store('North') AS result";
  async function identity(client, alias) {
    await client.query('SET LOCAL ROLE authenticated');
    await client.query("SELECT set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",
      [data.users[alias].id, JSON.stringify({ sub: data.users[alias].id, role: 'authenticated' })]);
  }
  async function begin(client, alias) {
    await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
    if (alias) await identity(client, alias);
  }
  function pending(client, sql, parameters) {
    return client.query(sql, parameters).then(result => ({ result: result.rows[0]?.result }), error => ({ error }));
  }
  async function blocked(waiter, blocker) {
    const until = Date.now() + 10000;
    while (Date.now() < until) {
      const result = await admin.query('SELECT $2::int=ANY(pg_blocking_pids($1::int)) AS blocked', [waiter, blocker]);
      if (result.rows[0].blocked) { assertions++; return; }
      await setTimeout(50);
    }
    throw new Error('The third connection did not observe the expected blocker.');
  }
  async function race(firstAlias, firstSql, firstParameters, secondAlias, secondSql, secondParameters, finish = 'COMMIT') {
    await begin(a, firstAlias);
    const first = (await a.query(firstSql, firstParameters)).rows[0].result;
    await begin(b, secondAlias);
    const waiting = pending(b, secondSql, secondParameters);
    try {
      await blocked(bPid, aPid);
      await a.query(finish);
      const second = await waiting;
      await b.query(second.error ? 'ROLLBACK' : 'COMMIT');
      return { first, second };
    } finally {
      await a.query('ROLLBACK');
      await waiting;
      await b.query('ROLLBACK');
    }
  }
  async function noPartialNorth() {
    equal(await count('course_auth37_private.memberships', "store='North' AND active"), 1);
    equal(await count('course_auth37_private.invitations', "store='North' AND state='accepted'"), 1);
  }
  try {
    b = await adminConnection();
    aPid = (await a.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    bPid = (await b.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    observerPid = (await admin.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    equal(new Set([observerPid, aPid, bPid]).size, 3);
    await run('IN7', async () => {
      await reset(37);
      const deadline = future(5);
      await create('wait-past-expiry', deadline);
      await begin(a);
      await a.query("SELECT store FROM course_auth37_private.stores WHERE store='North' FOR UPDATE");
      await begin(b, 'alice');
      equal((await b.query('SELECT transaction_timestamp() < $1::timestamptz AS before_expiry', [deadline])).rows[0].before_expiry, true);
      const waiting = pending(b, acceptSql, ['wait-past-expiry']);
      try {
        await blocked(bPid, aPid);
        await setTimeout(Math.max(1, Date.parse(deadline) - Date.now() + 100));
        await a.query('COMMIT');
        const result = await waiting;
        equal(result.error?.detail, 'invitation_expired');
        await b.query('ROLLBACK');
      } finally { await a.query('ROLLBACK'); await waiting; await b.query('ROLLBACK'); }
      await rejects(() => accept('wait-past-expiry'), 'P0001', 'invitation_expired');
      equal(await count('course_auth37_private.memberships', "store='North'"), 0);
    }, 'Native claim-setting waiter plus observer-confirmed blocking; real API expiry control');
    await run('IN10', async () => {
      await reset(37);
      await create('two-accepts');
      const result = await race('alice', acceptSql, ['two-accepts'], 'alice', acceptSql, ['two-accepts']);
      equal(result.second.result, result.first);
      equal(await accept('two-accepts'), result.first);
      await noPartialNorth();
    }, 'Native two-worker schedule with third observer; API replay control');
    await run('IN11', async () => {
      await reset(37);
      await create('failed-creator');
      await admin.query(`CREATE FUNCTION course_auth37_private.fail_acceptance() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF current_setting('course.lifecycle_fail',true) = 'yes' THEN
            PERFORM pg_advisory_xact_lock(373811);
            RAISE EXCEPTION 'Controlled failure after membership insert';
          END IF;
          RETURN NEW;
        END $$;
        CREATE TRIGGER fail_acceptance BEFORE UPDATE ON course_auth37_private.invitations
        FOR EACH ROW WHEN (NEW.state='accepted') EXECUTE FUNCTION course_auth37_private.fail_acceptance();`);
      let first;
      let second;
      try {
        await admin.query('SELECT pg_advisory_lock(373811)');
        await begin(a, 'alice');
        await a.query("SELECT set_config('course.lifecycle_fail','yes',true)");
        first = pending(a, acceptSql, ['failed-creator']);
        await blocked(aPid, observerPid);
        await begin(b, 'alice');
        second = pending(b, acceptSql, ['failed-creator']);
        await blocked(bPid, aPid);
        await admin.query('SELECT pg_advisory_unlock(373811)');
        equal((await first).error?.code, 'P0001');
        await a.query('ROLLBACK');
        const result = await second;
        equal(result.error, undefined);
        await b.query('COMMIT');
        equal(await accept('failed-creator'), result.result);
        await noPartialNorth();
      } finally {
        await admin.query('SELECT pg_advisory_unlock(373811)');
        if (first) await first;
        await a.query('ROLLBACK');
        if (second) await second;
        await b.query('ROLLBACK');
        await admin.query('DROP TRIGGER fail_acceptance ON course_auth37_private.invitations; DROP FUNCTION course_auth37_private.fail_acceptance()');
      }
    }, 'Private administrative failure gate after membership insertion; two workers and observer; no public delay parameter');
    for (const [id, firstSql, firstAlias, secondSql, secondAlias, finish] of [
      ['IN12', cancelSql, 'bob', acceptSql, 'alice', 'COMMIT'],
      ['IN13', acceptSql, 'alice', cancelSql, 'bob', 'COMMIT'],
      ['IN14', cancelSql, 'bob', acceptSql, 'alice', 'ROLLBACK']
    ]) await run(id, async () => {
      await reset(37);
      await create('competing-transition');
      const result = await race(firstAlias, firstSql, ['competing-transition'], secondAlias, secondSql, ['competing-transition'], finish);
      if (id === 'IN12') {
        equal(result.second.error?.detail, 'invitation_cancelled');
        await rejects(() => accept('competing-transition'), 'P0001', 'invitation_cancelled');
        equal(await count('course_auth37_private.memberships', "store='North'"), 0);
      } else {
        if (id === 'IN13') equal(result.second.error?.detail, 'invitation_accepted');
        else equal(result.second.result?.state, 'accepted');
        equal((await accept('competing-transition')).membership_active, true);
        await noPartialNorth();
      }
    }, 'Native competing transitions with observed waiter; API result control');
    await run('IN15', async () => {
      await reset(37);
      await create('key-one');
      await create('key-two');
      const result = await race('alice', acceptSql, ['key-one'], 'alice', acceptSql, ['key-two']);
      equal(result.second.error?.detail, 'already_member');
      await rejects(() => accept('key-two'), 'P0001', 'already_member');
      await noPartialNorth();
      equal(await count('course_auth37_private.invitations', "request_key='key-two' AND state='pending'"), 1);
    }, 'Native two-key acceptance schedule with third observer; API conflict control');
    await run('IN18', async () => {
      for (const removalFirst of [true, false]) {
        await reset(37);
        await create('original');
        await create('pending-reinvitation');
        const member = await accept('original');
        if (removalFirst) {
          const result = await race('bob', removeSql(37), [member.accepted_membership_id], 'alice', acceptSql, ['pending-reinvitation']);
          equal(result.second.error?.detail, 'invitation_cancelled');
        } else {
          await begin(a);
          await a.query("SELECT store FROM course_auth37_private.stores WHERE store='North' FOR UPDATE");
          await identity(a, 'alice');
          await begin(b, 'bob');
          const waiting = pending(b, removeSql(37), [member.accepted_membership_id]);
          try {
            await blocked(bPid, aPid);
            await rejects(() => a.query(acceptSql, ['pending-reinvitation']), 'P0001', 'already_member');
            await a.query('ROLLBACK');
            equal((await waiting).error, undefined);
            await b.query('COMMIT');
          } finally { await a.query('ROLLBACK'); await waiting; await b.query('ROLLBACK'); }
        }
        equal(await count('course_auth37_private.memberships', "store='North' AND active"), 0);
        equal(await count('course_auth37_private.memberships', "store='North'"), 1);
        await rejects(() => accept('pending-reinvitation'), 'P0001', 'invitation_cancelled');
      }
    }, 'Both native removal/acceptance orderings with third observer; API denial controls');
    for (const id of ['SE7', 'SE8', 'SE9']) await run(id, async () => {
      await reset(38);
      const member = await rpc(38, 'alice', 'read_store', { p_store: 'North' });
      if (id === 'SE7') {
        const result = await race('alice', readSql, [], 'bob', removeSql(38), [member.membership_id]);
        equal(result.first.actor, data.users.alice.id);
        equal(result.second.result?.active, false);
      } else {
        const result = await race('bob', removeSql(38), [member.membership_id], 'alice', readSql, [], id === 'SE9' ? 'ROLLBACK' : 'COMMIT');
        if (id === 'SE8') equal(result.second.error?.code, '42501');
        else equal(result.second.result?.actor, data.users.alice.id);
      }
      if (id === 'SE9') equal((await rpc(38, 'alice', 'read_store', { p_store: 'North' })).actor, data.users.alice.id);
      else await rejects(() => rpc(38, 'alice', 'read_store', { p_store: 'North' }), '42501');
      equal((await rpc(38, 'alice', 'read_store', { p_store: 'South' })).actor, data.users.alice.id);
      equal((await admin.query('SELECT receipt FROM course_auth38_private.receipts')).rows, [{ receipt: historicalReceipt() }]);
    }, 'Native read/removal schedule with observer-confirmed blocking; API and retained-history controls');
  } finally {
    await a.query('ROLLBACK');
    await a.end();
    if (b) { await b.query('ROLLBACK'); await b.end(); }
  }
}

async function sessionCases() {
  await reset(38);
  let pair;
  await run('SE1', async () => {
    pair = await twoSessions(config, data.users.alice);
    report.environment.observedTokenSecondsRemaining = Math.floor(Math.min(pair.a.expiresAt, pair.b.expiresAt) - Date.now() / 1000);
    equal((await observeStores(config, pair)).map(row => row.result?.store), ['North', 'South', 'North', 'South']);
  });
  for (const [id, scope] of [['SE3', 'local'], ['SE4', 'global']]) await run(id, async () => {
    pair = await twoSessions(config, data.users.alice);
    const sessionIds = [pair.a.sessionId, pair.b.sessionId];
    equal(await count('auth.sessions', 'user_id=$1 AND id=ANY($2::uuid[])', [data.users.alice.id, sessionIds]), 2);
    equal(Math.min(pair.a.expiresAt, pair.b.expiresAt) - Date.now() / 1000 > 30, true);
    await signOut(config, pair.a, scope);
    const remaining = (await admin.query('SELECT id FROM auth.sessions WHERE user_id=$1 AND id=ANY($2::uuid[]) ORDER BY id', [data.users.alice.id, sessionIds])).rows.map(row => row.id);
    equal(remaining, scope === 'local' ? [pair.b.sessionId] : []);
    equal((await observeStores(config, pair)).map(row => row.result?.store), ['North', 'South', 'North', 'South']);
    equal(Math.min(pair.a.expiresAt, pair.b.expiresAt) > Date.now() / 1000, true);
    equal(await count('course_auth38_private.memberships', 'actor=$1 AND active', [data.users.alice.id]), 2);
  });
  await run('SE2', async () => {
    const session = await login('alice');
    const wait = session.expiresAt * 1000 + leeway * 1000 + 1000 - Date.now();
    if (wait < 1000 || wait > 360000) throw new Error('Use a disposable token lifetime at most 300 seconds with enough time for an expiry observation.');
    let remaining = wait;
    while (remaining > 0) {
      const step = Math.min(30000, remaining);
      console.log('Waiting for the original fixture token to expire; no refresh.');
      await setTimeout(step);
      remaining -= step;
    }
    const result = await dataRequest(config, session.token, 'course_auth38_api', 'rpc/read_store', { method: 'POST', body: { p_store: 'North' } });
    equal(result.status, 401);
    sessions.alice = await login('alice');
    equal((await rpc(38, 'alice', 'read_store', { p_store: 'North' })).store, 'North');
    equal(await count('course_auth38_private.memberships', 'actor=$1 AND active', [data.users.alice.id]), 2);
  });
  await run(['SE5', 'SE6', 'SE11'], async () => {
    await loginAll();
    pair = await twoSessions(config, data.users.alice);
    const member = await rpc(38, 'alice', 'read_store', { p_store: 'North' });
    equal(await rpc(38, 'alice', 'read_own_receipt', { p_store: 'North', p_key: 'accepted-before-removal' }), historicalReceipt());
    await removeMember(config, sessions.bob.token, 'North', member.membership_id, 38);
    equal((await observeStores(config, pair)).map(row => row.code || row.result?.store), ['42501', 'South', '42501', 'South']);
    sessions.alice = await login('alice');
    await rejects(() => rpc(38, 'alice', 'read_store', { p_store: 'North' }), '42501');
    equal((await rpc(38, 'alice', 'read_store', { p_store: 'South' })).store, 'South');
    await rejects(() => rpc(38, 'alice', 'read_own_receipt', { p_store: 'North', p_key: 'accepted-before-removal' }), '42501');
    equal((await admin.query('SELECT store,actor,request_key,receipt FROM course_auth38_private.receipts')).rows,
      [{ store: 'North', actor: data.users.alice.id, request_key: 'accepted-before-removal', receipt: historicalReceipt() }]);
  });
  await run('SE10', async () => {
    const identities = ['alice', 'bob', 'outsider', 'anon', 'alice'];
    const results = await Promise.all(identities.map(alias => request(38, alias, 'rpc/read_store', { method: 'POST', body: { p_store: 'South' } })));
    equal(results.map(result => result.body?.actor || result.body?.code), [data.users.alice.id, '42501', '42501', '42501', data.users.alice.id]);
    equal((await observeStores(config, pair)).map(row => row.code || row.result?.store), ['42501', 'South', '42501', 'South']);
  });
  await run('SE12', async () => {
    await providerRequest(config, 'user', { data: { course_admin: true, course_store: 'North' } }, sessions.alice.token);
    sessions.alice = await login('alice');
    await rejects(() => rpc(38, 'alice', 'read_store', { p_store: 'North' }), '42501');
    equal((await rpc(38, 'alice', 'read_store', { p_store: 'South' })).store, 'South');
    for (const table of ['memberships', 'receipts']) equal((await dataRequest(config, sessions.alice.token, 'course_auth38_private', table, { method: 'DELETE' })).status >= 400, true);
    equal(await count('course_auth38_private.receipts'), 1);
    equal(await count('course_auth38_private.memberships', "store='North' AND active"), 0);
  });
  await run('SE13', async () => {
    const token = sessions.alice.token;
    const pieces = token.split('.');
    pieces[2] = (pieces[2][0] === 'a' ? 'b' : 'a') + pieces[2].slice(1);
    const result = await dataRequest(config, pieces.join('.'), 'course_auth38_api', 'rpc/read_store', { method: 'POST', body: { p_store: 'South' } });
    equal(result.status, 401);
    await rejects(() => rpc(38, 'anon', 'read_store', { p_store: 'South' }), '42501');
    equal(await count('course_auth38_private.memberships', "store='South' AND active"), 1);
  });
  await run('SE14', async () => {
    await reset(38);
    await transferLab(admin, 38, data.users);
    pair = await twoSessions(config, data.users.alice);
    const member = await command(config, pair.a.token, 38, 'read_store', { p_store: 'ProjectA' });
    await removeMember(config, sessions.bob.token, 'ProjectA', member.membership_id, 38);
    equal((await observeStores(config, pair, ['ProjectA', 'ProjectB'])).map(row => row.code || row.result?.store), ['42501', 'ProjectB', '42501', 'ProjectB']);
    sessions.alice = await login('alice');
    await rejects(() => rpc(38, 'alice', 'read_store', { p_store: 'ProjectA' }), '42501');
    equal((await rpc(38, 'alice', 'read_store', { p_store: 'ProjectB' })).store, 'ProjectB');
    equal((await admin.query('SELECT receipt FROM course_auth38_private.receipts')).rows[0].receipt,
      { project: 'ProjectA', actor: data.users.alice.id, submission: 'submitted-work', hours: 6 });
  }, 'Reference SQL/API transfer; unaided reader attempt remains pending');
}

async function mailCases() {
  if (!process.argv.includes('--mail')) {
    for (const id of ['OB7', 'OB8', 'OB9', 'OB10']) report.cases.push({ id, status: 'pending', evidence: 'Run with --mail in the designated captured-mail project; hidden terminal input required' });
    return;
  }
  await reset(36);
  const address = await privateInput('Fresh disposable captured-mail address');
  const password = await privateInput('Password for this disposable account');
  let actor;
  let hash;
  async function recordSignup(email, password) {
    const record = { email, password, attemptedAt: new Date().toISOString(), state: 'outcome-unreconciled' };
    data.signupAttempts ||= [];
    data.signupAttempts.push(record);
    await writeFile(process.env.COURSE_LIFECYCLE_MANIFEST || '.env.account-lifecycle.json', JSON.stringify(data, null, 2), { mode: 0o600 });
    return record;
  }
  async function recordActor(record, id) {
    record.id = id;
    record.state = 'account-observed';
    await writeFile(process.env.COURSE_LIFECYCLE_MANIFEST || '.env.account-lifecycle.json', JSON.stringify(data, null, 2), { mode: 0o600 });
  }
  await run('OB7', async () => {
    const recorded = await recordSignup(address, password);
    await signUp(config, address, password);
    const rows = (await admin.query('SELECT id,email_confirmed_at FROM auth.users WHERE email=$1', [address])).rows;
    equal(rows.length, 1);
    equal(rows[0].email_confirmed_at, null);
    actor = rows[0].id;
    await recordActor(recorded, actor);
    await assert.rejects(signIn(config, address, password), error => error.code === 'email_not_confirmed' && error.status >= 400 && error.status < 500); assertions++;
    hash = await privateInput('TokenHash from the captured confirmation message');
    equal((await confirmSignup(config, hash)).actor, actor);
    equal((await signIn(config, address, password)).actor, actor);
    equal((await admin.query('SELECT email_confirmed_at IS NOT NULL AS confirmed FROM auth.users WHERE id=$1', [actor])).rows[0].confirmed, true);
    equal(await count('course_auth36_api.profiles', 'actor=$1', [actor]), 0);
    equal(await count('course_auth36_private.memberships', 'actor=$1', [actor]), 0);
  }, 'Provider signup, captured token, verification and independent login; no hosted delivery claim');
  await run('OB9', async () => {
    const before = await count('auth.sessions', 'user_id=$1', [actor]);
    await assert.rejects(confirmSignup(config, hash), error => error.code === 'otp_expired' && error.status >= 400 && error.status < 500); assertions++;
    equal(await count('auth.sessions', 'user_id=$1', [actor]), before);
    equal(await count('course_auth36_private.memberships', 'actor=$1', [actor]), 0);
  });
  await run('OB10', async () => {
    console.log('Wait for the configured mail rate limit before confirming the next hidden prompt.');
    await privateInput('Press Enter after the recorded mail rate limit');
    await signUp(config, address, password);
    equal((await admin.query('SELECT id FROM auth.users WHERE email=$1', [address])).rows, [{ id: actor }]);
    equal(await count('course_auth36_api.profiles', 'actor=$1', [actor]), 0);
    equal(await count('course_auth36_private.memberships', 'actor=$1', [actor]), 0);
  }, 'Repeated signup response deliberately not interpreted as account existence; scoped administrator reconciliation');
  await run('OB8', async () => {
    const expiredAddress = await privateInput('Different fresh disposable address for expiry');
    const expiredPassword = randomBytes(24).toString('base64url');
    const recorded = await recordSignup(expiredAddress, expiredPassword);
    await signUp(config, expiredAddress, expiredPassword);
    const rows = (await admin.query('SELECT id,email_confirmed_at FROM auth.users WHERE email=$1', [expiredAddress])).rows;
    equal(rows.length, 1);
    await recordActor(recorded, rows[0].id);
    equal(rows[0].email_confirmed_at, null);
    const expiredHash = await privateInput('Unconsumed TokenHash for the expiry account');
    console.log('Waiting beyond the configured 60-second confirmation lifetime.');
    for (let i = 0; i < 3; i++) await setTimeout(22000);
    await assert.rejects(confirmSignup(config, expiredHash), error => error.code === 'otp_expired' && error.status >= 400 && error.status < 500); assertions++;
    equal((await admin.query('SELECT email_confirmed_at FROM auth.users WHERE id=$1', [rows[0].id])).rows[0].email_confirmed_at, null);
    equal(await count('course_auth36_private.memberships', 'actor=$1', [rows[0].id]), 0);
    equal(await count('course_auth36_api.profiles', 'actor=$1', [rows[0].id]), 0);
  });
}

try {
  admin = await adminConnection();
  report.environment = { database: (await admin.query('SELECT version() AS version')).rows[0].version, verifierLeewaySeconds: leeway,
    authVersion: runtime.authVersion, dataApiVersion: runtime.dataApiVersion, emailConfirmation: runtime.emailConfirmation,
    otpExpirySeconds: runtime.otpExpirySeconds, sessionEnforcement: runtime.sessionEnforcement,
    projectKeyType: config.key.startsWith('sb_publishable_') ? 'publishable' : 'legacy anon',
    expectedPath: 'JWT validation plus current membership, without SQL session lookup', hostedDelivery: 'pending', readerAttempts: 'pending' };
  await onboarding();
  await invitations();
  await nativeCases();
  await sessionCases();
  await mailCases();
  const expected = [...Array.from({ length: 12 }, (_, i) => 'OB' + (i + 1)), ...Array.from({ length: 22 }, (_, i) => 'IN' + (i + 1)), ...Array.from({ length: 14 }, (_, i) => 'SE' + (i + 1))];
  equal(report.cases.map(row => row.id).sort(), expected.sort());
  console.log(JSON.stringify({ ...report, assertions }, null, 2));
} catch (error) {
  console.error(JSON.stringify({ status: 'failed', case: currentCase, code: error.code || 'CHECK_FAILED', note: 'Inspect the named fixture check locally; provider payloads and credentials are omitted.' }));
  process.exitCode = 1;
} finally {
  if (admin) await admin.end();
}
