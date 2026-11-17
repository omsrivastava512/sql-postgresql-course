# Schema evolution: research log

Date: 17 November 2026. Companion: [research and lesson specification](Schema%20evolution%20-%20research%20and%20lesson%20specification.md). Scope: specify proposed lessons 39–41, using existing repository tools for bounded research. No lesson files, dependencies, services, hosted projects or Git history are changed by this work.

## Starting evidence and repository audit

The authoritative repository is `omsrivastava512/sql-postgresql-course`, a non-fork with default branch main. At the execution preflight, the live GitHub main was `52ee0936002aad1f476ab397b9d0208321dbe8e3`. Local main was `cbec64a`, two commits ahead and zero behind, with `57aee31` between them. The two local commits specify and implement account-lifecycle lessons 36–38. All-state pull-request and issue lists were empty; recent upstream commits and research-folder searches found no equivalent schema-evolution specification. This is a dated observation, not a claim about future upstream state.

The tracked working tree was clean. The only untracked material was the user's `learning/`, outside this task. Its four file hashes were recorded before work and are checked again at close. No fetch, stage, commit, push, merge or history rewrite was required or performed.

Read the existing [compatible-change article](../../../articles/17-compatible-change.md), [transaction boundaries](../../../articles/06-transaction-boundaries.md), [order snapshots](../../../articles/29-order-snapshots.md), [conflicting edits](../../../articles/30-conflicting-edits.md), [request replay](../../../articles/32-request-replay.md), inventory O07/O08/O15, authoring guidance, navigation and current verification conventions. Lesson 17 already supplies a versioned additive change, resumable backfill, preservation checks and a lock-timeout exercise. The new work therefore centres on coexistence of two representations, exact reconciliation and retirement of an old contract. O15 backup restoration is a separate unfinished objective.

## Questions that guided the research

1. What makes replacing a representation harder than adding a defaulted column?
2. Which synchronization approach makes the consistency boundary visible without requiring another service?
3. What prevents an old copy from replacing a recent edit, and what proves copying is complete?
4. Can the old application actually represent all new states during fallback?
5. Which facts can SQL enforce, which require concurrent execution evidence, and which belong to deployment operations?

The search began with the Stripe account already used by lesson 17. GitHub supplied an operational counterexample to a simplistic trigger recommendation. GitLab supplied maintained migration/finalization and removal guidance. PostgreSQL documentation supplied the relevant database semantics. Search snippets were discovery aids; the passages recorded below were inspected on the original pages. No secondary summaries were used as technical authority.

## Source register and inspected passages

All URLs below were accessed on 17 November 2026. Section names identify passages more reliably than rendered line numbers. Dates belong to the named article where available; maintained documentation is labelled as such instead of inventing a publication date. No company is claimed to use our fictional address schema.

| ID | Original source, author and date | Passage inspected and supported finding | Use and limit |
|---|---|---|---|
| S1 | [Online migrations at scale](https://stripe.com/blog/online-migrations), Jacqueline Xu, Stripe, 2 February 2017; firsthand engineering account | Parts 1–4: duplicate new writes before backfilling, compare read paths, change writes incrementally, remove obsolete data after callers stop depending on it | Grounds the migration sequence and comparison gate. Its subscription migration and offline processing are not our SQL fixture or a scale result for it |
| S2 | [gh-ost: GitHub's online schema migration tool for MySQL](https://github.blog/news-insights/company-news/gh-ost-github-s-online-migration-tool-for-mysql/), Shlomi Noach, 1 August 2016; firsthand operational/tool account | “What's wrong with trigger-based migrations?” and “Triggerless”: reported lock contention, work that persists while copying pauses, and the binlog alternative | Requires us to discuss foreground cost and a stop policy. MySQL operational experience does not establish identical PostgreSQL behaviour |
| S3 | [Batched background migrations](https://docs.gitlab.com/development/database/batched_background_migrations/), GitLab contributors; maintained guidance, no single publication date | “Idempotence” and “Finalize a batched background migration”: small retryable work and an explicit completion/finalization step before depending on migrated data | Informs copy replay and the separate read gate. No Sidekiq integration or GitLab release-stop rules are imported |
| S4 | [Avoiding downtime in migrations](https://docs.gitlab.com/development/database/avoiding_downtime_in_migrations/), GitLab contributors; maintained guidance | “Dropping columns”: running processes, cached schema and dependent views; separate ignoring, dropping and cleanup stages | Informs the caller/dependency checklist. Its three-release Rails procedure is not a universal deployment interval |
| S5 | [Migration Style Guide](https://docs.gitlab.com/development/migration_style_guide/), GitLab contributors; maintained guidance | Reversibility discussion: production roll-forward, separate backup recovery for self-managed upgrades, and information-losing changes | Supports distinguishing recovery operations; does not verify our backup restoration or a production rollback |
| PGT | [Overview of Trigger Behavior](https://www.postgresql.org/docs/17/trigger-definition.html), PostgreSQL Global Development Group, version 17 documentation | Trigger execution participates in the originating transaction; errors roll back both effects | Technical authority for the atomic bridge mechanism; probe P2 checks one bounded failure |
| PGL | [Explicit Locking](https://www.postgresql.org/docs/17/explicit-locking.html), PostgreSQL Global Development Group, version 17 documentation | Row locks: FOR SHARE conflicts with row updates; FOR UPDATE waits for conflicting lockers; consistent lock order matters | Informs the proposed phase gate and ordered customer locks. No native wait or deadlock was executed here |
| PGI | [Transaction Isolation](https://www.postgresql.org/docs/17/transaction-iso.html), PostgreSQL Global Development Group, version 17 documentation | READ COMMITTED queries take statement snapshots; a waiting updater considers the concurrent update and its condition | Informs fresh reads after acquiring locks. Sequential probe P5 is not concurrent transaction evidence |
| PGV | [Function Volatility Categories](https://www.postgresql.org/docs/17/xfunc-volatility.html), PostgreSQL Global Development Group, version 17 documentation | VOLATILE procedural functions obtain fresh snapshots for queries they execute | Informs phase-check/data-query separation. The complete caller functions are still to be implemented |
| PGA | [ALTER TABLE](https://www.postgresql.org/docs/17/sql-altertable.html), PostgreSQL Global Development Group, version 17 documentation | Description and DROP COLUMN: differing lock requirements, ACCESS EXCLUSIVE default and dependency handling | Informs RESTRICT removal and timeout schedule N4; no native DDL wait ran |
| PGU | [INSERT](https://www.postgresql.org/docs/17/sql-insert.html), PostgreSQL Global Development Group, version 17 documentation | ON CONFLICT arbiter and conditional update semantics | Informs deterministic target identity and guarded replacement. An upsert alone is not the migration protocol |

## Decisions and rejected shortcuts

- Keep three lessons: synchronization, reconciliation, retirement are distinct decisions with independent transfers. No research finding required a fourth lesson.
- Preserve one default slot, including a NULL value. Deleting the slot on clear would make “uncopied” and “copied empty” indistinguishable and complicate stale-copy recovery.
- Choose a one-way transactional bridge during overlap. Application dual writes remain a valid alternative only when all writers and their transaction boundaries are accounted for. Two independent commits are the deliberate failure case.
- Avoid bidirectional triggers. The direction changes under one phase gate; the new function temporarily mirrors the original field in a single transaction. A source-of-truth switch is explicit, not inferred from which row was edited last.
- Keep one default-address revision on the customer as a coordination field. A copied row retains the same revision; named addresses have their own revisions. Customer deletion and named-key rename/delete/reuse are outside this bounded contract, rather than silently underspecified.
- Copy locked current source rows in ascending identity order, committing the cursor with them. A revision guard is useful defensive logic, but a greater target revision than a freshly locked source indicates a broken invariant. Equal revision with unequal text also stops the job.
- Delay named addresses until the fallback window closes. The compatibility promise concerns what the old application can represent, not whether its old column still exists.
- Keep accepted order addresses separate and unchanged. Migration of present preferences must not rewrite accepted historical facts.
- Gate phase changes with exact reconciliation and an expected epoch. Successful transition request IDs are replayable records; retrying an old successful instruction must not move a later phase backwards.
- Use a short exclusive phase lock for handoffs, not an outage covering the full copy. This depends on adopted controlled callers and remains a proposed concurrency protocol pending the native schedules.

These are our design choices derived from the research and course requirements. None is attributed to a vendor as an implementation fact. The shared gate is an educational simplification whose cost and deployment assumptions must remain visible in the eventual lessons.

## Bounded research probe

The following original JavaScript uses the repository's existing `@electric-sql/pglite` package (0.5.10) and Node's built-in assertions. It creates one ephemeral in-memory database. It does not connect to PostgreSQL, start a service, install software, create a filesystem database, or implement the proposed lesson APIs. The target-only sentinel CHECK is an intentional fault-injection device, not a business rule.

Run from the repository root by passing this code block to `node --input-type=module`. The block is also extractable by its `schema-evolution-probe` marker; no extra script file is required.

```javascript
// schema-evolution-probe
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const upsert = `INSERT INTO probe.customer_addresses AS target
  (customer_id, address_key, address_text, revision)
  VALUES ($1, 'default', $2, $3)
  ON CONFLICT (customer_id, address_key) DO UPDATE
  SET address_text = EXCLUDED.address_text, revision = EXCLUDED.revision
  WHERE target.revision < EXCLUDED.revision`;
const mismatchSql = `SELECT c.customer_id,
  CASE WHEN a.customer_id IS NULL THEN 'missing'
       WHEN c.delivery_address IS DISTINCT FROM a.address_text THEN 'text'
       WHEN c.default_revision <> a.revision THEN 'revision' END AS problem
  FROM probe.customers c LEFT JOIN probe.customer_addresses a
    ON a.customer_id = c.customer_id AND a.address_key = 'default'
  WHERE a.customer_id IS NULL
     OR c.delivery_address IS DISTINCT FROM a.address_text
     OR c.default_revision <> a.revision ORDER BY c.customer_id`;
const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const target = async id => (await rows(
  "SELECT address_text, revision FROM probe.customer_addresses WHERE customer_id=$1 AND address_key='default'",
  [id]))[0];
async function expectCode(sql, expected) {
  let actual;
  try { await db.exec(sql); } catch (error) { actual = error.code; }
  assert.equal(actual, expected);
}
async function copyBatch(interrupt = false) {
  return db.transaction(async tx => {
    const progress = (await tx.query('SELECT * FROM probe.copy_progress FOR UPDATE')).rows[0];
    if (progress.finished) return 0;
    const selected = (await tx.query(`SELECT * FROM probe.customers
      WHERE customer_id > $1 AND customer_id <= $2
      ORDER BY customer_id LIMIT 2 FOR UPDATE`, [progress.last_id, progress.high_water])).rows;
    for (const customer of selected) {
      const prior = (await tx.query(`SELECT * FROM probe.customer_addresses
        WHERE customer_id=$1 AND address_key='default' FOR UPDATE`, [customer.customer_id])).rows[0];
      if (prior && (Number(prior.revision) > Number(customer.default_revision)
        || (Number(prior.revision) === Number(customer.default_revision)
          && prior.address_text !== customer.delivery_address))) throw new Error('copy conflict');
      await tx.query(upsert, [customer.customer_id, customer.delivery_address, customer.default_revision]);
    }
    const last = selected.length ? selected.at(-1).customer_id : progress.high_water;
    await tx.query('UPDATE probe.copy_progress SET last_id=$1, finished=$2',
      [last, Number(last) === Number(progress.high_water)]);
    if (interrupt) throw new Error('injected interruption');
    return selected.length;
  });
}
try {
  await db.exec(`CREATE SCHEMA probe;
    CREATE TABLE probe.customers (
      customer_id bigint PRIMARY KEY, delivery_address text,
      default_revision bigint NOT NULL CHECK (default_revision > 0));
    CREATE TABLE probe.accepted_orders (
      order_id bigint PRIMARY KEY, customer_id bigint REFERENCES probe.customers,
      accepted_delivery_address text NOT NULL);
    INSERT INTO probe.customers VALUES
      (1,'14 Cedar Lane',1),(2,'8 River Road',1),(3,NULL,1),(4,'14 Cedar Lane',1);
    INSERT INTO probe.accepted_orders VALUES (501,1,'2 Old Wharf');
    CREATE TABLE probe.customer_addresses (
      customer_id bigint REFERENCES probe.customers,
      address_key text CHECK (address_key ~ '^[a-z][a-z0-9_-]{0,31}$'),
      address_text text, revision bigint NOT NULL CHECK (revision > 0),
      PRIMARY KEY (customer_id,address_key),
      CHECK (address_key='default' OR address_text IS NOT NULL),
      CHECK (address_text IS NULL OR address_text !~ '^[[:space:]]*$'),
      CHECK (address_text IS DISTINCT FROM '!reject-target!'));
    CREATE TABLE probe.copy_progress (
      last_id bigint NOT NULL, high_water bigint NOT NULL, finished boolean NOT NULL);
    INSERT INTO probe.copy_progress VALUES (0,4,false);
    CREATE FUNCTION probe.bridge() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF EXISTS (SELECT 1 FROM probe.customer_addresses
        WHERE customer_id=NEW.customer_id AND address_key='default'
          AND (revision > NEW.default_revision OR
            (revision=NEW.default_revision AND address_text IS DISTINCT FROM NEW.delivery_address)))
      THEN RAISE EXCEPTION 'bridge conflict'; END IF;
      INSERT INTO probe.customer_addresses AS target VALUES
        (NEW.customer_id,'default',NEW.delivery_address,NEW.default_revision)
      ON CONFLICT (customer_id,address_key) DO UPDATE
        SET address_text=EXCLUDED.address_text,revision=EXCLUDED.revision
        WHERE target.revision < EXCLUDED.revision;
      RETURN NEW;
    END $$;
    CREATE TRIGGER mirror_default AFTER INSERT OR UPDATE OF delivery_address,default_revision
      ON probe.customers FOR EACH ROW EXECUTE FUNCTION probe.bridge();`);
  console.log('Engine: ' + (await rows('SHOW server_version'))[0].server_version);

  await db.exec(`UPDATE probe.customers SET delivery_address='22 Cedar Lane',default_revision=2 WHERE customer_id=1;
    UPDATE probe.customers SET delivery_address=NULL,default_revision=2 WHERE customer_id=3;
    INSERT INTO probe.customers VALUES (5,'9 Hill Walk',1);`);
  assert.equal((await target(1)).address_text, '22 Cedar Lane');
  assert.equal((await target(3)).address_text, null);
  assert.equal((await target(5)).address_text, '9 Hill Walk');
  assert.equal(await target(2), undefined);
  console.log('PASS P1 bridge edit, clear and creation; untouched row still missing');

  await expectCode(`UPDATE probe.customers SET delivery_address='!reject-target!',
    default_revision=2 WHERE customer_id=2`, '23514');
  const unchanged = (await rows('SELECT * FROM probe.customers WHERE customer_id=2'))[0];
  assert.equal(unchanged.delivery_address, '8 River Road');
  assert.equal(Number(unchanged.default_revision), 1);
  assert.equal(await target(2), undefined);
  console.log('PASS P2 target failure rolls back originating edit');

  await assert.rejects(copyBatch(true), /injected interruption/);
  assert.equal(Number((await rows('SELECT last_id FROM probe.copy_progress'))[0].last_id), 0);
  assert.equal(await target(2), undefined);
  console.log('PASS P3 interrupted batch rolls back rows and progress');

  assert.equal(await copyBatch(), 2);
  await db.exec("UPDATE probe.customers SET delivery_address='16 River Road',default_revision=2 WHERE customer_id=2");
  assert.equal(await copyBatch(), 2);
  assert.equal(await copyBatch(), 0);
  assert.deepEqual(await rows(mismatchSql), []);
  assert.equal(Number((await rows('SELECT count(*) AS n FROM probe.customer_addresses'))[0].n), 5);
  console.log('PASS P4 resumed and repeated copy; complete nullable values and identities');

  await db.query(upsert, [2, '8 River Road', 1]);
  await db.query(upsert, [3, 'obsolete address', 1]);
  assert.equal((await target(2)).address_text, '16 River Road');
  assert.equal((await target(3)).address_text, null);
  assert.equal(Number((await target(3)).revision), 2);
  console.log('PASS P5 guarded stale tuples cannot overwrite an edit or resurrect a clear');

  await db.exec(`UPDATE probe.customer_addresses SET address_text='14 Cedar Lane' WHERE customer_id=1;
    UPDATE probe.customer_addresses SET address_text='22 Cedar Lane' WHERE customer_id=4;`);
  assert.deepEqual((await rows(mismatchSql)).map(row => Number(row.customer_id)), [1,4]);
  assert.equal(Number((await rows('SELECT count(*) AS n FROM probe.customer_addresses'))[0].n), 5);
  await db.exec(`UPDATE probe.customer_addresses SET revision=3 WHERE customer_id=2;
    DELETE FROM probe.customer_addresses WHERE customer_id=3;`);
  assert.deepEqual((await rows(mismatchSql)).map(row => row.problem), ['text','revision','missing','text']);
  await db.exec(`UPDATE probe.customer_addresses a SET address_text=c.delivery_address,revision=c.default_revision
    FROM probe.customers c WHERE a.customer_id=c.customer_id AND a.address_key='default';
    INSERT INTO probe.customer_addresses SELECT customer_id,'default',delivery_address,default_revision
      FROM probe.customers WHERE customer_id=3;
    CREATE TEMP TABLE staging(customer_id bigint,address_key text);
    INSERT INTO staging VALUES (1,'default'),(1,'default');`);
  assert.equal((await rows('SELECT customer_id FROM staging GROUP BY customer_id,address_key HAVING count(*)>1')).length, 1);
  assert.deepEqual(await rows(mismatchSql), []);
  console.log('PASS P6 equal counts hide wrong values; revision/missing/duplicate mapping detected');

  await expectCode("INSERT INTO probe.customer_addresses VALUES (1,'default','duplicate',1)", '23505');
  await expectCode("INSERT INTO probe.customer_addresses VALUES (999,'default','orphan',1)", '23503');
  await expectCode("INSERT INTO probe.customer_addresses VALUES (1,'work',NULL,1)", '23514');
  console.log('PASS P7 key, foreign-key and named-address null constraints reject invalid rows');

  assert.equal((await rows('SELECT accepted_delivery_address FROM probe.accepted_orders WHERE order_id=501'))[0].accepted_delivery_address, '2 Old Wharf');
  assert.equal((await target(1)).address_text, '22 Cedar Lane');
  console.log('PASS P8 accepted address survives current-address edits and copy repair');
} catch (error) {
  console.error('FAIL ' + (error.code ?? '') + ' ' + error.message);
  process.exitCode = 1;
} finally {
  await db.close();
}
```

### Execution record

Executed on 17 November 2026 using PGlite 0.5.10; its engine reported PostgreSQL 18.6. The course's technical references target PostgreSQL 17, so this is not a native PostgreSQL 17 result. The exact block produced:

```text
Engine: 18.6
PASS P1 bridge edit, clear and creation; untouched row still missing
PASS P2 target failure rolls back originating edit
PASS P3 interrupted batch rolls back rows and progress
PASS P4 resumed and repeated copy; complete nullable values and identities
PASS P5 guarded stale tuples cannot overwrite an edit or resurrect a clear
PASS P6 equal counts hide wrong values; revision/missing/duplicate mapping detected
PASS P7 key, foreign-key and named-address null constraints reject invalid rows
PASS P8 accepted address survives current-address edits and copy repair
```

This probe is intentionally narrower than the lesson acceptance matrix: no caller roles, phase gate, transition helper, retirement DDL or native multi-session schedule is implemented by it. It does not establish lesson completion or production safety.

The probe's stale-tuple test deliberately presents cached rows directly to a conditional upsert. It validates that guard only. The selected implementation instead locks and rereads source rows; a newer target than that fresh source must be investigated. P6's repair is an owner-only in-memory fixture reset from the known original authority, not an automatically available repair endpoint. Its comparison query covers missing/text/revision discrepancies; the full proposed reconciliation must additionally report orphan/extra rows and premature named addresses.

## Completion checks and remaining work

The research output is the two documents plus navigation links in the repository README and course map. It does not publish proposed lessons as available. The phase table, caller contracts, transition edges, copy rules, acceptance IDs and independent transfers were cross-checked together. Review also corrected the proposed helper placement to follow the repository's existing flat verifier convention and made the function privileges and fallback boundary explicit.

| Close check | Result and boundary |
|---|---|
| In-memory SQL | P1–P8 passed on PostgreSQL 18.6 / PGlite 0.5.10; no native or lesson-level acceptance claim |
| Local Markdown links outside learning | PASS: 1,385 references in 114 Markdown files. Evaluated the existing checker in memory with only learning excluded and its root set to the repository; the checker file is unchanged |
| Full `npm run check:links` | Still fails on the pre-existing `thread://` reference in learning/Full-Stack-Backend-Curriculum.md. Left unchanged as required |
| Markdown and encoding | Balanced code fences, consistent table widths, unique heading text and no replacement characters in both new documents |
| Scope and whitespace | Only two new research files and the two navigation files changed; `git diff --check` passed; existing articles/labs/tests/dependencies and inventory/counts remain unchanged |
| Learning preservation | All four pre-work SHA-256 hashes match the closing hashes; learning remains untracked and untouched |
| Git delivery | No staging, commit or push; these research changes remain available for review |

The existing lesson suites were not rerun for a documentation-only change. The embedded probe is the relevant executable check for the SQL examples actually added here.

Pending implementation work is specified in the companion document: three articles/labs with independent setups and transfers, controlled functions, transactional bridge and handoff, copying/reconciliation, transition history, helper integration, course records and the SE01–SE18 acceptance matrix. A research probe passing is not a substitute for those deliverables.

Native N1–N4 schedules require real persistent database connections and observer evidence. Deployment readiness, actual dropped-reply behaviour, performance, caches/jobs, hosted verification and human reader trials remain pending. No VM, Docker, WSL, database service or hosted project is required or started for this research checkpoint. Backup restoration remains a separate future lesson with separate evidence.
