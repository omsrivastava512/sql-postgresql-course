import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setTimeout } from 'node:timers/promises';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { randomBytes } from 'node:crypto';
import { runTransition, runCopyBatch as copyTransaction } from '../labs/41-retiring-old-contracts/migration.mjs';

const mode = process.argv.slice(2);
if (mode.length !== 1 || !['--embedded', '--database'].includes(mode[0])) throw new Error('Choose --embedded or --database.');
const native = mode[0] === '--database';
if (native && !process.env.COURSE_DATABASE_URL) throw new Error('Set COURSE_DATABASE_URL to a disposable teaching database.');
const options = { connectionString: process.env.COURSE_DATABASE_URL, connectionTimeoutMillis: 5000, statement_timeout: 10000 };
const db = native ? new pg.Client({ ...options, application_name: 'schema-evolution-observer' }) : new PGlite();
const exec = sql => native ? db.query(sql) : db.exec(sql);
const dirs = {39:'39-synchronized-representations',40:'40-migration-reconciliation',41:'41-retiring-old-contracts'};
const script = async (n, name) => exec(await readFile(new URL('../labs/' + dirs[n] + '/' + name + '.sql', import.meta.url), 'utf8'));
let checks = 0;
function equal(actual, expected) { assert.deepEqual(actual, expected); checks++; }
async function denied(operation, code, message) {
  await assert.rejects(operation, e => e.code === code && (!message || e.message === message));
  checks++;
}
async function one(sql) { return (await db.query(sql)).rows[0]; }
async function value(sql) { return Object.values(await one(sql))[0]; }
async function role(name, task) {
  await exec('SET ROLE ' + name);
  try { return await task(); } finally { await exec('RESET ROLE'); }
}
async function runCopyBatch(n) {
  return role('course_schema' + n + '_copy_worker', () => copyTransaction(db, 'course_schema' + n));
}
async function reconcileDefaults(n) {
  return (await db.query('SELECT problem, customer_id::int AS id FROM course_schema' + n + '.reconcile_defaults()')).rows;
}
const t = 'course_schema41';
const step = (key, epoch, phase) => runTransition(db, t, key, epoch, phase);
async function fixture(n) { await script(n,'setup'); await script(n,'solution'); }

async function checkCompatibility() {
  const s = 'course_schema39';
  await script(39,'setup');
  await role(s + '_v2_client', async () => {
    for (const call of ["create_customer(7,'Uma',NULL)",'get_default(1)',"set_default(1,1,NULL)",'list_addresses(1)', "save_named(1,'work',0,'A')"]) {
      await denied(db.query('SELECT * FROM ' + s + '.v2_' + call),'P0001','not_expanded');
    }
  });
  await role(s + '_v1_client', async () => {
    equal((await one("SELECT * FROM " + s + ".v1_create_customer(9,'Uma',NULL)")).address_text,null);
    equal((await one('SELECT * FROM ' + s + '.v1_get_default(1)')).address_text,'14 Cedar Lane');
    equal(Number((await one("SELECT * FROM " + s + ".v1_set_default(1,1,'22 Cedar Lane')")).revision),2);
    await denied(db.query('SELECT * FROM ' + s + '.customers'),'42501');
  });
  await script(39,'solution');
  await role(s + '_v2_client', async () => {
    equal((await one('SELECT * FROM ' + s + '.v2_list_addresses(1)')).address_text,'22 Cedar Lane');
    await denied(db.query('UPDATE ' + s + '.customers SET delivery_address=NULL'),'42501');
    await denied(db.query('SELECT * FROM ' + s + '.v1_get_default(1)'),'42501');
    await denied(db.query("SELECT * FROM " + s + ".v2_save_named(1,'work',0,'Lake')"),'P0001','named_addresses_disabled');
    await db.query('SELECT * FROM ' + s + '.v2_set_default(3,1,NULL)');
    await db.query("SELECT * FROM " + s + ".v2_create_customer(5,'Esha','14 Cedar Lane')");
  });
  await role(s + '_v1_client', () => db.query("SELECT * FROM " + s + ".v1_set_default(4,1,'14 Cedar Lane')"));
  equal(Number(await value("SELECT count(*) FROM " + s + ".customer_addresses WHERE address_text='14 Cedar Lane'")),2);
  equal((await one('SELECT address_text FROM ' + s + '.customer_addresses WHERE customer_id=3')).address_text,null);
  equal(await value('SELECT count(*)::int FROM ' + s + '.customer_addresses WHERE customer_id=2'),0);
  await exec("ALTER TABLE " + s + ".customer_addresses ADD CHECK (address_text IS DISTINCT FROM 'failure')");
  await denied(db.query("SELECT * FROM " + s + ".v1_set_default(4,2,'failure')"),'23514');
  equal(Number((await one('SELECT * FROM ' + s + '.v1_get_default(4)')).revision),2);
  equal(Number((await one('SELECT revision FROM ' + s + '.customer_addresses WHERE customer_id=4')).revision),2);
  await exec("UPDATE course_schema39.customer_addresses SET address_text='wrong' WHERE customer_id=4");
  await denied(db.query("SELECT * FROM course_schema39.v1_set_default(4,2,'next')"), 'P0001', 'bridge_conflict');
  equal((await one('SELECT * FROM course_schema39.v1_get_default(4)')).address_text,'14 Cedar Lane');
  equal(await value('SELECT accepted_delivery_address FROM ' + s + '.accepted_orders'),'2 Old Wharf');
}

async function checkCopy() {
  const s = 'course_schema40';
  await script(40,'setup');
  await script(40,'solution');
  equal(await reconcileDefaults(40),[]);
  await exec('TRUNCATE ' + s + '.customer_addresses; UPDATE ' + s + '.copy_progress SET last_id=0, finished=false');
  await exec('BEGIN');
  await role(s + '_copy_worker', () => db.query('SELECT * FROM course_schema40.copy_next_batch()'));
  await exec('ROLLBACK');
  equal(await value('SELECT last_id::int FROM ' + s + '.copy_progress'),0);
  equal(await value('SELECT count(*)::int FROM ' + s + '.customer_addresses'),0);
  for (const [text,rev] of [['wrong',1],['8 River Road',2]]) {
    await db.query("INSERT INTO " + s + ".customer_addresses VALUES (2,'default',$1,$2)",[text,rev]);
    await denied(runCopyBatch(40),'P0001','copy_conflict');
    equal(await value('SELECT count(*)::int FROM ' + s + '.customer_addresses WHERE customer_id=1'),0);
    equal(await value('SELECT last_id::int FROM ' + s + '.copy_progress'),0);
    await exec('DELETE FROM ' + s + '.customer_addresses WHERE customer_id=2');
  }
  equal(Number((await runCopyBatch(40)).last_id),2);
  await db.query("SELECT * FROM " + s + ".v2_set_default(2,1,'new')");
  await db.query("SELECT * FROM " + s + ".v1_set_default(3,1,NULL)");
  await db.query("SELECT * FROM " + s + ".v2_create_customer(6,'Farah',NULL)");
  await denied(db.query("SELECT * FROM " + s + ".v1_set_default(2,1,'stale')"),'P0001','stale_revision');
  equal((await runCopyBatch(40)).finished,true);
  equal((await runCopyBatch(40)).selected_count,0);
  equal(await reconcileDefaults(40),[]);
  await exec("UPDATE " + s + ".customer_addresses SET address_text=CASE customer_id WHEN 1 THEN 'new' ELSE '14 Cedar Lane' END WHERE customer_id IN (1,2)");
  equal(await reconcileDefaults(40),[{problem:'text_mismatch',id:1},{problem:'text_mismatch',id:2}]);
  await exec("UPDATE " + s + ".customer_addresses a SET address_text=c.delivery_address FROM " + s + ".customers c WHERE c.customer_id=a.customer_id");
  await denied(db.query("INSERT INTO " + s + ".customer_addresses VALUES (2,'default','dup',2)"),'23505');
  await denied(db.query("INSERT INTO " + s + ".customer_addresses VALUES (99,'default','orphan',2)"),'23503');
  await exec("CREATE TEMP TABLE staging AS SELECT customer_id,address_key FROM " + s + ".customer_addresses UNION ALL SELECT 2,'default'");
  equal(Number(await value('SELECT customer_id FROM staging GROUP BY customer_id,address_key HAVING count(*)>1')),2);
  await exec('DROP TABLE staging');
  const gapSetup = await readFile(new URL('../labs/40-migration-reconciliation/setup.sql', import.meta.url),'utf8');
  await exec(gapSetup.replace("(2, 'Bilal'", "(20, 'Bilal'"));
  await script(40,'solution');
  equal(await value('SELECT last_id::int FROM course_schema40.copy_progress'),20);
  await db.query("SELECT * FROM course_schema40.v1_create_customer(2,'New arrival',NULL)");
  equal(await reconcileDefaults(40),[]);
}

async function checkPhase(p) {
  const old = ['expanded','new_reads'].includes(p);
  const multiple = ['address_book','retired'].includes(p);
  for (const v of [1,2]) {
    const prefix = t + '.v' + v + '_';
    const id = {expanded:20,new_reads:30,new_writes:40,address_book:50,retired:60}[p]+v;
    await role(t + '_v' + v + '_client', async () => {
      const calls = ["create_customer("+id+",'Test','first')",'get_default('+id+')',"set_default("+id+",1,'second')"];
      for (const [i,call] of calls.entries()) {
        const sql='SELECT * FROM '+prefix+call;
        if (v===1 && !old) await denied(db.query(sql),'P0001','old_client_retired');
        else equal((await one(sql)).address_text,i===2?'second':'first');
      }
      if (v===2) {
        const save = "SELECT * FROM "+prefix+"save_named("+id+",'work',0,'office')";
        if (multiple) {
          equal(Number((await one(save)).revision),1);
          await denied(db.query(save),'23505');
          equal(Number((await one("SELECT * FROM "+prefix+"save_named("+id+",'work',1,'new office')")).revision),2);
        } else await denied(db.query(save),'P0001','named_addresses_disabled');
        equal((await db.query('SELECT * FROM '+prefix+'list_addresses('+id+')')).rows.map(x=>x.address_key),multiple?['default','work']:['default']);
      }
    });
  }
  equal(await value('SELECT accepted_delivery_address FROM '+t+'.accepted_orders WHERE order_id=501'),'2 Old Wharf');
}

async function checkCutover() {
  await fixture(41);
  await checkPhase('expanded');
  await exec('BEGIN ISOLATION LEVEL REPEATABLE READ');
  await denied(db.query('SELECT * FROM course_schema41.v1_get_default(1)'), '25001');
  await exec('ROLLBACK');
  await denied(db.query('SELECT * FROM course_schema41.v2_get_default(NULL)'), '22023');
  equal((await db.query('SELECT * FROM course_schema41.v2_get_default(1000)')).rows, []);
  await denied(db.query('SELECT * FROM course_schema41.v2_set_default(1000,1,NULL)'), 'P0001', 'unknown_customer');
  await exec('ALTER TABLE course_schema41.customers DISABLE TRIGGER mirror_default');
  await denied(step('read',1,'new_reads'), 'P0001', 'bridge_disabled');
  await exec('ALTER TABLE course_schema41.customers ENABLE TRIGGER mirror_default');
  await exec('BEGIN');
  await exec('ALTER TABLE course_schema41.customer_addresses DROP CONSTRAINT customer_addresses_customer_id_fkey');
  await db.query("INSERT INTO course_schema41.customer_addresses VALUES (1000,'default',NULL,1)");
  equal(await reconcileDefaults(41), [{problem:'orphan',id:1000}]);
  await exec('ROLLBACK');
  await exec('BEGIN');
  await exec('ALTER TABLE course_schema41.customer_addresses DROP CONSTRAINT customer_addresses_revision_check');
  await denied(db.query("SELECT * FROM course_schema41.advance('read',1,'new_reads')"), 'P0001', 'target_constraints_changed');
  await exec('ROLLBACK');
  await exec("DELETE FROM "+t+".customer_addresses WHERE customer_id=3");
  await denied(step('read',1,'new_reads'),'P0001','reconciliation_failed');
  equal(await value('SELECT epoch::int FROM '+t+'.migration_state'),1);
  await exec("INSERT INTO "+t+".customer_addresses VALUES (3,'default',NULL,1),(1,'work','bad',1)");
  await denied(step('read',1,'new_reads'),'P0001','reconciliation_failed');
  await exec("DELETE FROM "+t+".customer_addresses WHERE address_key='work'");
  await step('read',1,'new_reads');
  await exec('BEGIN');
  await exec('DELETE FROM course_schema41.customer_addresses WHERE customer_id=1');
  await denied(db.query('SELECT * FROM course_schema41.v2_get_default(1)'), 'P0001', 'missing_default');
  await exec('ROLLBACK');
  await checkPhase('new_reads');
  await step('fallback-read',2,'expanded');
  await step('read-again',3,'new_reads');
  await step('write',4,'new_writes');
  await exec("ALTER TABLE course_schema41.customers ADD CONSTRAINT mirror_failure CHECK (delivery_address IS DISTINCT FROM 'rejected')");
  await denied(db.query("SELECT * FROM course_schema41.v2_set_default(1,1,'rejected')"), '23514');
  equal((await one('SELECT * FROM course_schema41.v2_get_default(1)')).address_text,'14 Cedar Lane');
  equal(await reconcileDefaults(41),[]);
  await exec('ALTER TABLE course_schema41.customers DROP CONSTRAINT mirror_failure');
  await checkPhase('new_writes');
  equal(await reconcileDefaults(41),[]);
  await step('fallback-write',5,'new_reads');
  await db.query("SELECT * FROM "+t+".v1_set_default(1,1,'fresh')");
  equal((await one('SELECT * FROM '+t+'.v2_get_default(1)')).address_text,'fresh');
  await step('write-again',6,'new_writes');
  await step('book',7,'address_book');
  await denied(db.query("SELECT * FROM course_schema41.v2_save_named(1,'default',0,'duplicate')"),'22023');
  await denied(db.query("SELECT * FROM course_schema41.v2_save_named(1,'work',0,NULL)"),'22023');
  await checkPhase('address_book');
  await db.query("SELECT * FROM "+t+".v2_set_default(1,2,'only new')");
  equal(await value('SELECT delivery_address FROM '+t+'.customers WHERE customer_id=1'),'fresh');
  await denied(step('unsafe',8,'new_reads'),'P0001','unsupported_edge');
  const replay = await step('read',1,'new_reads');
  equal([Number(replay.resulting_epoch),replay.current_phase,Number(replay.current_epoch)],[2,'address_book',8]);
  await denied(step('read',1,'new_writes'),'22023','request_id_reused');
  await denied(step('late',1,'retired'),'P0001','stale_epoch');
  await exec('CREATE VIEW '+t+'.legacy_report AS SELECT delivery_address FROM '+t+'.customers');
  await denied(step('retire',8,'retired'),'2BP01');
  equal(await value("SELECT count(*)::int FROM "+t+".migration_steps WHERE request_id='retire'"),0);
  await exec('DROP VIEW '+t+'.legacy_report');
  await step('retire',8,'retired');
  await checkPhase('retired');
  await denied(db.query('SELECT delivery_address FROM '+t+'.customers'),'42703');
  await denied(step('back',9,'expanded'),'P0001','unsupported_edge');
}
async function checkTransfers() {
  await script(39,'transfer');
  await exec("UPDATE course_ticket39.tickets SET primary_email=NULL WHERE id=71");
  equal(await value('SELECT count(*)::int FROM course_ticket39.contacts WHERE ticket_id=71 AND email IS NULL'),1);
  equal(await value('SELECT count(*)::int FROM course_ticket39.contacts WHERE ticket_id=72'),0);
  await denied(db.query("UPDATE course_ticket39.tickets SET primary_email='invalid' WHERE id=71"),'23514');
  equal(await value('SELECT primary_email FROM course_ticket39.tickets WHERE id=71'),null);
  await script(40,'transfer');
  await exec("INSERT INTO course_threshold40.settings AS s VALUES (7,'alarm',70,3) ON CONFLICT (device_id,slot) DO UPDATE SET threshold=EXCLUDED.threshold, revision=EXCLUDED.revision WHERE s.revision < EXCLUDED.revision");
  equal(await value('SELECT threshold FROM course_threshold40.settings WHERE device_id=7'),80);
  equal(await value('SELECT threshold FROM course_threshold40.settings WHERE device_id=12'),null);
  await script(41,'transfer');
  equal(await value('SELECT count(*)::int FROM course_invoice41.recipients WHERE subscription_id=83'),2);
  equal(await value("SELECT email FROM course_invoice41.recipients WHERE slot='primary'"),'finance@example.test');
  equal(await value('SELECT accepted_recipient FROM course_invoice41.issued_invoices'),'accounts@example.test');
}

async function checkRestrictedConnection(member, allowed, forbidden) {
  const login = 'course_evolution_check_' + randomBytes(8).toString('hex');
  const password = randomBytes(32).toString('hex');
  const url = new URL(options.connectionString);
  url.username = login;
  url.password = password;
  const client = new pg.Client({ ...options, connectionString: url.href });
  await db.query("CREATE ROLE " + login + " LOGIN PASSWORD '" + password + "' IN ROLE " + member);
  try {
    await client.connect();
    equal((await client.query('SELECT current_user AS actor')).rows[0].actor, login);
    await client.query(allowed);
    await denied(client.query(forbidden), '42501');
  } finally {
    try { await client.end(); }
    finally { await db.query('DROP ROLE ' + login); }
  }
}

async function runNativeSchedules() {
  const a = new pg.Client({...options, application_name:'schema-evolution-a'});
  const b = new pg.Client({...options, application_name:'schema-evolution-b'});
  try {
    await a.connect();
    await b.connect();
    const aid=(await a.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    const bid=(await b.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    async function releaseAfterWait(operation, ending, timeoutExpected=false, beforeRelease) {
      const pending=operation.then(result=>({result}),error=>({error}));
      const deadline=Date.now()+5000;
      while (true) {
        const {rows}=await db.query('SELECT $1::int=ANY(pg_blocking_pids($2)) AS blocked',[aid,bid]);
        if (rows[0].blocked) break;
        if (Date.now()>deadline) throw new Error('Expected B to wait on A.');
        await setTimeout(15);
      }
      if (timeoutExpected) equal((await pending).error?.code,'55P03');
      if (beforeRelease) await beforeRelease();
      await a.query(ending);
      const outcome=await pending;
      if (outcome.error && !timeoutExpected) throw outcome.error;
      return outcome.result;
    }
    const copy='SELECT * FROM course_schema40.copy_next_batch()';
    const edit="SELECT * FROM course_schema40.v1_set_default(1,1,'concurrent')";
    async function prepareCopy() {
      await fixture(40);
      await exec('TRUNCATE course_schema40.customer_addresses; UPDATE course_schema40.copy_progress SET last_id=0, finished=false');
    }
    for (const ending of ['COMMIT','ROLLBACK']) {
      await prepareCopy();
      await a.query('BEGIN');
      await a.query(edit);
      await releaseAfterWait(b.query(copy),ending);
      equal(await value('SELECT address_text FROM course_schema40.customer_addresses WHERE customer_id=1'),ending==='COMMIT'?'concurrent':'14 Cedar Lane');
    }
    await prepareCopy();
    await a.query('BEGIN');
    await a.query('SELECT phase FROM course_schema40.migration_state WHERE singleton FOR SHARE');
    await a.query('SELECT * FROM course_schema40.copy_progress FOR UPDATE');
    await a.query('SELECT customer_id FROM course_schema40.customers ORDER BY customer_id LIMIT 2 FOR UPDATE');
    await releaseAfterWait(b.query(edit),'COMMIT',false,() => a.query(copy));
    equal(await value('SELECT address_text FROM course_schema40.customer_addresses WHERE customer_id=1'),'concurrent');
    await a.query('BEGIN');
    await a.query("SELECT * FROM course_schema40.v2_set_default(1,2,'winning edit')");
    await releaseAfterWait(denied(b.query("SELECT * FROM course_schema40.v1_set_default(1,2,'stale edit')"),
      'P0001','stale_revision'),'COMMIT');
    equal(await value('SELECT address_text FROM course_schema40.customer_addresses WHERE customer_id=1'),'winning edit');
    for (const ending of ['COMMIT','ROLLBACK']) {
      await prepareCopy();
      await a.query('BEGIN');
      await a.query(copy);
      const work=await releaseAfterWait(b.query(copy),ending);
      equal(Number(work.rows[0].last_id),ending==='COMMIT'?4:2);
      await runCopyBatch(40);
      equal(await reconcileDefaults(40),[]);
    }
    await fixture(41);
    await checkRestrictedConnection('course_schema41_v1_client',
      'SELECT * FROM course_schema41.v1_get_default(1)', 'SELECT * FROM course_schema41.customers');
    await checkRestrictedConnection('course_schema41_v2_client',
      'SELECT * FROM course_schema41.v2_list_addresses(1)', 'SELECT * FROM course_schema41.customer_addresses');
    await checkRestrictedConnection('course_schema41_copy_worker',
      'SELECT * FROM course_schema41.copy_next_batch()', 'SELECT * FROM course_schema41.v1_get_default(1)');
    await step('read',1,'new_reads');
    await exec("UPDATE course_schema41.customer_addresses SET address_text='wrong' WHERE customer_id=2");
    await denied(runTransition(b,t,'write',2,'new_writes'),'P0001','reconciliation_failed');
    equal((await a.query('SELECT * FROM course_schema41.v1_get_default(2)')).rows[0].address_text,'8 River Road');
    await exec("BEGIN; SELECT phase FROM course_schema41.migration_state FOR UPDATE; UPDATE course_schema41.customer_addresses SET address_text='8 River Road' WHERE customer_id=2; COMMIT");
    await a.query('BEGIN');
    await a.query("SELECT * FROM course_schema41.v1_set_default(1,1,'during handoff')");
    await releaseAfterWait(runTransition(b,t,'write',2,'new_writes'),'COMMIT');
    await denied(b.query('SELECT * FROM course_schema41.v1_get_default(1)'),'P0001','old_client_retired');
    equal(await reconcileDefaults(41),[]);
    await step('fallback',3,'new_reads');
    await a.query('BEGIN');
    await a.query("SELECT * FROM course_schema41.advance('again',4,'new_writes')");
    await releaseAfterWait(denied(b.query('SELECT * FROM course_schema41.v1_get_default(1)'),'P0001','old_client_retired'),'COMMIT');
    equal((await runTransition(b,t,'again',4,'new_writes')).current_phase,'new_writes');
    await a.query('SELECT * FROM course_schema41.v2_set_default(1,2,NULL)');
    equal(await reconcileDefaults(41),[]);
    await step('many',5,'address_book');
    await a.query('BEGIN');
    await a.query('SELECT delivery_address FROM course_schema41.customers');
    await releaseAfterWait(runTransition(b,t,'drop',6,'retired'),'COMMIT',true);
    equal(await value('SELECT epoch::int FROM course_schema41.migration_state'),6);
    equal(await value('SELECT delivery_address FROM course_schema41.customers WHERE customer_id=1'),null);
    equal(await value("SELECT count(*)::int FROM course_schema41.migration_steps WHERE request_id='drop'"),0);
    await step('drop',6,'retired');
    equal(await value('SELECT accepted_delivery_address FROM course_schema41.accepted_orders'),'2 Old Wharf');
  } finally {
    await Promise.allSettled([a,b].map(client=>client.end()));
  }
}

try {
  if (native) await db.connect();
  console.log('PostgreSQL ' + await value('SHOW server_version'));
  await checkCompatibility();
  await checkCopy();
  await checkCutover();
  await checkTransfers();
  if (native) await runNativeSchedules();
  console.log('PASS ' + checks + ' schema evolution checks (' + mode[0] + ').');
} catch (error) {
  console.error(error.code ?? error.name, error.message, error.where ?? '');
  process.exitCode=1;
} finally {
  if (native) await db.end(); else await db.close();
}
