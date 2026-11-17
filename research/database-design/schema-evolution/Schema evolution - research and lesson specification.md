# Safe schema evolution: research and lesson specification

Research checkpoint: 17 November 2026. Proposed lessons 39–41; no articles, labs or migration helpers for this batch are implemented. The [research log](Schema%20evolution%20-%20research%20log.md) records sources, a bounded in-memory probe and outstanding verification. This is an original fictional shop example, not a description of a vendor's schema.

## Decision and teaching purpose

Develop three lessons about replacing a live representation: introduce a compatible replacement, copy and reconcile existing records, then switch authority and retire the old fields. Use a shop moving from one delivery address on each customer to a separate address book. Keep multiple-address features disabled during the reversible part of the migration. Enable them only after explicitly ending support for the old application.

Choose a one-way PostgreSQL trigger during overlap, followed by an explicit handoff to a new write function. All supported callers go through controlled database functions. During overlap they change the original customer field; the trigger synchronizes the replacement in the same transaction. After handoff the new function writes the replacement and temporarily mirrors the original field. There are never two independent authorities or two opposing triggers.

This deliberately bounded design gives a learner a visible consistency invariant and a precise fallback boundary. It does not claim zero latency, production throughput, automatic application deployment or safe migration of arbitrary direct SQL clients.

## Existing coverage and the gap

| Existing material | Reuse as a prerequisite | What this batch adds |
|---|---|---|
| [17: Compatible change](../../../articles/17-compatible-change.md) | Add a nullable field, default old callers, bounded backfill, migration history, constraint validation, lock timeout | Replace one representation with another; choose authority; compare actual contents; remove an old contract |
| [06: Transaction boundaries](../../../articles/06-transaction-boundaries.md) | Both effects commit or neither does | A synchronization failure must abort the originating customer edit |
| [29: Order snapshots](../../../articles/29-order-snapshots.md) | Accepted facts survive changes to their current source | An accepted delivery address is not regenerated from today's address book |
| [30: Conflicting edits](../../../articles/30-conflicting-edits.md) | Expected revisions reject stale intent | Every supported writer and copy operation obeys one version policy |
| [31: Lock order](../../../articles/31-lock-order.md) and [32: Request replay](../../../articles/32-request-replay.md) | Ordered locking, bounded transaction retry, unknown commit outcomes | Copy progress and phase changes have explicit replay semantics |
| [23: Database roles](../../../articles/23-database-roles.md) and [26: Privileged code](../../../articles/26-privileged-code.md) | Restricted callers and narrowly granted functions | Prevent a retired caller or direct table write from bypassing the migration protocol |
| [Inventory](../../../TOPIC_INVENTORY.md), O07/O08/O15 | O07/O08 already include a bounded additive migration; O15 remains planned | Extend O07 with reconciliation and O08 with representation replacement and retirement. Do not claim O15 backup restoration coverage |

Do not repeat lesson 17's introductory backfill or turn lesson 39 into a permissions tutorial. Supply the role setup and explain the one new synchronization decision. These lessons advance independently of the author's personal study pace. Research completion alone does not change inventory status or course counts.

## Evidence and alternatives

Jacqueline Xu's [Stripe account](https://stripe.com/blog/online-migrations) describes separating subscriptions from customer records through incremental write/read changes and eventual removal. Its comparison of old and new reads motivates a separate reconciliation gate here. Stripe also retained a representation in the old store during its write transition. Our address model, PostgreSQL functions and phase protocol are our own design; the report does not establish their performance or correctness.

Shlomi Noach's [GitHub account](https://github.blog/news-insights/company-news/gh-ost-github-s-online-migration-tool-for-mysql/) reports serious lock contention and persistent trigger overhead during MySQL migrations, and explains gh-ost's asynchronous approach. That is a useful counterexample to treating triggers as free. It is not evidence that PostgreSQL has identical behaviour, nor a recommendation to run gh-ost on PostgreSQL.

| Approach | Benefit in this example | Cost and failure mode | Decision |
|---|---|---|---|
| Application dual writes in one database transaction | Visible in application code; both writes can be atomic | Every deployed writer must adopt both writes before copying starts; an overlooked script can diverge the copies | Explain and contrast; do not use as the initial bridge |
| Two independent application commits | Easy to demonstrate | A failure between commits leaves inconsistent representations | Intentionally broken prediction example only |
| Database synchronization in the originating transaction | One bridge catches every supported original-field write | Adds work and locks to customer edits; a bad target constraint can block the original write; pausing the copy does not pause this work | Selected for overlap in this single-database exercise |
| Stop writers, copy everything, deploy together | Few coexistence states; attractive for a small offline system | Requires an agreed outage; copy duration becomes outage duration | Valid alternative, not selected for the continuing-edit exercise |
| Asynchronous change capture | Can separate copying from foreground write work | Requires lag tracking, ordered replay, deletes and a catch-up barrier | Discuss as a boundary; no CDC infrastructure or new dependency |

GitLab's [background migration guidance](https://docs.gitlab.com/development/database/batched_background_migrations/) distinguishes retryable jobs from finalization. We likewise separate a completed cursor from permission to use the replacement. Its [column-removal guidance](https://docs.gitlab.com/development/database/avoiding_downtime_in_migrations/) also accounts for running processes and cached schema information. We borrow the need for separate readiness and removal evidence, not its Rails machinery or release cadence.

## Fixed example and representation rules

Use one isolated schema per future lab: `course_schema39`, `course_schema40`, `course_schema41`. Each lab starts independently. In the contract below, qualify every object with that lab's schema.

Starting tables:

- `customers(customer_id bigint PRIMARY KEY CHECK > 0, customer_name text NOT NULL, delivery_address text NULL, default_revision bigint NOT NULL CHECK > 0)`. Non-null names and addresses must contain a non-whitespace character; use the predicate `value !~ '^[[:space:]]*$'`, with NULL permitted only for an address. IDs are immutable and never reused. This exercise supports creating and editing addresses, not deleting customers or editing customer names.
- `accepted_orders(order_id bigint PRIMARY KEY, customer_id bigint NOT NULL REFERENCES customers, accepted_delivery_address text NOT NULL)`. The address is a copied fact from acceptance time. The migration never updates it. Acceptance and fulfillment workflows are outside this batch.
- `migration_state(singleton boolean PRIMARY KEY CHECK(singleton), phase text NOT NULL, epoch bigint NOT NULL)`, exactly one row, initially `legacy, 0`. Only the migration owner can change it.
- `migration_steps(request_id text PRIMARY KEY, expected_epoch bigint NOT NULL, target_phase text NOT NULL, resulting_epoch bigint NOT NULL, completed_at timestamptz NOT NULL)`. Request IDs are nonblank. Store a successful transition and its payload in its transaction; no success row for a rollback.

Seed four customers, all at revision 1:

| ID | Name | Current delivery address |
|---|---|---|
| 1 | Asha | 14 Cedar Lane |
| 2 | Bilal | 8 River Road |
| 3 | Chen | SQL NULL: no default address |
| 4 | Divya | 14 Cedar Lane |

Order 501 belongs to customer 1 and contains `2 Old Wharf`, a previously accepted address. Customers 1 and 4 deliberately share text: address text must never identify a customer or collapse two records.

Expansion adds:

- `customer_addresses(customer_id bigint REFERENCES customers, address_key text, address_text text NULL, revision bigint NOT NULL CHECK > 0, PRIMARY KEY(customer_id, address_key))`. Keys match `^[a-z][a-z0-9_-]{0,31}$`. The reserved key `default` is the deterministic destination of the original field. Other keys, such as `work`, identify separate saved addresses for that customer; identical text at different keys is allowed.
- A default row always exists after successful reconciliation, including when its text is SQL NULL. NULL means the customer cleared or never supplied a default address, not an uncopied record. Only `default` may have NULL text. Non-null text is nonblank and otherwise preserved exactly, with no parsing or postal normalization.
- `copy_progress(job_name text PRIMARY KEY, high_water bigint NOT NULL, last_id bigint NOT NULL, finished boolean NOT NULL)`, with one job named `customer-default-v1`. Capture the maximum existing customer ID, or 0, while expansion holds the phase gate. Start at cursor 0. A successful batch changes data and progress together.

Keep `customers.default_revision` permanently as the default address's coordination revision, including after removing `delivery_address`. Default address edits increment it exactly once, even if the submitted text equals the old text. A target default row carries that same revision. Named-address revisions start at 1 and change on each accepted edit; named keys cannot be renamed, deleted or reused in this bounded contract. Adding those operations is a separate extension, not an unspecified implementation choice.

## Caller and helper interfaces

These are proposed interfaces, not available functions. Implement caller functions in PL/pgSQL as `VOLATILE SECURITY DEFINER`, with explicit schema qualification and `search_path = pg_catalog, <lab_schema>, pg_temp`, following lesson 26's narrowly privileged function pattern. Revoke default PUBLIC execution and all direct caller table privileges, including SELECT. The function owner is a separate NOLOGIN, non-superuser role with only the table permissions these functions need, including the UPDATE privilege required to lock the phase row. It cannot perform schema DDL. Client roles cannot become it or create objects in the lab schema. Use distinct non-owner `v1_client`, `v2_client` and `copy_worker` roles prefixed with the lab schema name; grant each only its named functions plus schema USAGE. Administrative fault injection is labelled as bypassing the supported contract. These are trusted service-version roles; end-user ownership/tenant authorization is not being implemented again here.

SQL IDs and expected revisions have type bigint; names, addresses and keys have type text. Reject NULL IDs, keys and expected revisions with `22023`. Revision 0 is allowed only for a named-address creation; other expected revisions must be positive. An unknown customer returns no rows from either read/list interface, and raises `unknown_customer` on writes.

| Interface | Input and output | Required semantics |
|---|---|---|
| `v1_create_customer(id, name, address)` / `v2_create_customer(id, name, address)` | Return `customer_id, address_text, revision` | Create once with revision 1; duplicate ID fails `23505`. V2 is unavailable in legacy. Create the default row whenever the expanded schema is active |
| `v1_get_default(id)` / `v2_get_default(id)` | Return exactly one `customer_id, address_text, revision`, or zero rows for an unknown ID | Use the phase's read representation; fail on an unexpectedly missing target default after read cutover |
| `v1_set_default(id, expected_revision, address)` / `v2_set_default(id, expected_revision, address)` | Return the accepted row and new revision | Reject unknown customer or stale revision with `P0001` and distinct messages; NULL clears the default; never retry stale intent using a fetched revision |
| `v2_list_addresses(id)` | Ordered by `address_key`; returns key, text, revision | In expanded, expose the legacy default as a virtual row. From new_reads onward use target rows; include the NULL default row |
| `v2_save_named(id, key, expected_revision, address)` | Return key, text, revision | Only address_book/retired. Key must not be `default`; expected 0 creates, positive expected revision edits. Reject NULL and duplicate create; no rename/delete endpoint |
| `copy_next_batch()` | `selected_count, last_id, high_water, finished` | One transaction, at most two original customer rows; callable only in expanded. A finished call returns zero work without changing data |
| `reconcile_defaults()` | Rows `customer_id, problem, legacy_text, target_text, legacy_revision, target_revision` | Owner diagnostic, read-only; classifications below. No automatic repair and no permission to advance a phase |
| `runTransition(client, schema, requestId, expectedEpoch, targetPhase)` | Successful recorded outcome plus current phase/epoch | Future JavaScript helper using the existing database adapter; whitelist the three lab schemas; transactional, gated phase change. Reject unsupported edges and stale epochs |

All supported calls start at READ COMMITTED and acquire `SELECT ... FOR SHARE` on the singleton migration row before reading a customer or target row. Hold it until transaction end. Do not cache the phase outside that lock. Reads need this gate too, so retiring a read contract can drain in-flight calls. They then use a separate query for data, not a pre-gate snapshot. PostgreSQL documents the snapshot distinction for [VOLATILE functions](https://www.postgresql.org/docs/17/xfunc-volatility.html). Reject a caller transaction using another isolation level with `25001` in this exercise.

Lock order is always phase row, then copy-progress row if copying, then customer rows in ascending ID, then that customer's address row. Default and named writes lock their customer before testing expected revisions. Reads return their data using one statement after the phase check. No public function exposes arbitrary target writes. Helpers must not take customer locks and then attempt to upgrade the phase lock.

This common gate is intentionally small and centralized for the teaching fixture. It is an explicit assumption, not something an arbitrary existing application already satisfies. Adopt and enforce the contract before beginning expansion. Older direct SQL clients, imports, admin jobs, background workers and cached queries require a real inventory before applying this design elsewhere.

Both the two-row batch size and the full comparison while holding the exclusive gate are choices for a handful of synthetic rows. That final comparison temporarily blocks supported calls. A large live table needs measured comparison and lock durations before adopting this procedure. Pause copying on unacceptable foreground latency or lock waits, investigate the cause, and remember that the bridge still runs for foreground writes. Do not disable it while callers depend on the target staying synchronized. Production thresholds and an alternative large-table finalization protocol are not established by these fixtures.

## Phase contract and authority

| Phase | V1 callers | V2 callers | Authoritative default and synchronization | Named addresses / fallback |
|---|---|---|---|---|
| `legacy` | Read/write original field | Reject `not_expanded` | Customer field only | Off; original application works |
| `expanded` | Read/write original | Read original; write original through compatibility functions | Customer field; AFTER INSERT or UPDATE OF address/revision trigger copies default to target in the same transaction | Off; use original reads; target may still lack untouched rows |
| `new_reads` | Read/write original | Read target; write original | Customer field remains authority; same trigger | Off; return to expanded if target reads misbehave |
| `new_writes` | Read/write reject `old_client_retired` | Read/write target | Target authority; trigger removed; V2 function updates target and mirrors customer field/revision in one transaction | Off; fallback to new_reads is supported after reconciliation |
| `address_book` | Reject | Read/write target, including named keys | Target authority; no address-text mirror; default revision coordinator still updated | On; old application fallback is no longer supported |
| `retired` | Reject through a small retained deprecation stub | Same as address_book | Target authority; original address column removed | On; forward repair or separately planned recovery only |

All phase/contract failures use `P0001` with the named reason. Invalid request payloads use `22023`; ordinary NOT NULL/CHECK/unique/FK failures retain native codes. Access outside grants fails `42501`. Phase checks precede any reference to a possibly removed column. Retired V1 functions must contain only the gate and rejection, not dead SQL that references removed fields.

In expanded/new_reads the bridge performs an upsert on `(customer_id, 'default')`. It copies text and the source revision. Copying must not overwrite a larger target revision. Equal revision/equal text is a no-op; equal revision/different text or target revision greater than the locked source is a corruption signal, not permission to pick a winner. A legitimate original-field edit increments the source revision first. Its trigger must reject an already newer target or an equal-but-different target. No trigger writes back to customers.

In new_writes, lock the customer, compare the expected default revision, write the next revision to the target, then update the customer text and coordination revision, all in one transaction. A failure at either step rolls back both. In address_book/retired, the same function updates the target and coordination revision but never the legacy address text. Customer creation follows the same authority rule; after address_book any retained legacy address starts NULL and is not a fallback copy.

PostgreSQL's [trigger documentation](https://www.postgresql.org/docs/17/trigger-definition.html) establishes transaction participation, not application correctness. Our constraints, function grants, phase checks and verification must establish the rest.

## Copying, interruption and reconciliation

Only one copy job is needed. Multiple workers serialize on its progress row; do not introduce SKIP LOCKED, parallel shards or a background queue. At each invocation:

1. Begin a READ COMMITTED transaction; acquire the shared phase gate; require expanded.
2. Lock the progress row FOR UPDATE. If finished, return zero work.
3. Select up to two customers with `last_id < customer_id <= high_water`, ordered by ID, FOR UPDATE. Use the locked, current rows, not cached addresses fetched before the lock.
4. Insert missing default rows; update strictly older target revisions. Equal/equal is safe repetition. Equal/different or newer target raises a conflict and aborts the entire batch, including its cursor.
5. Advance to the largest selected ID. If none remain, set last_id to high_water and finished to true. A batch ending at high_water can also mark finished. Commit progress and copied values together.

New customers, including an explicitly assigned ID below the cursor, are covered by the bridge installed in the expansion transaction. High-water bounds copying work; it does not prove population completeness. Hard customer deletion and ID reuse are unavailable in this fixture. Clearing an address writes a NULL default row with a new revision so a stale copy cannot resurrect the old text.

For SQLSTATE `40001` or `40P01`, roll back and retry the whole transaction, at most three attempts, with the existing lesson-32 retry conventions. A migration/DDL lock timeout (`55P03`, `lock_timeout = '1s'` in the fixture) aborts the attempt and leaves its cursor/phase/history unchanged; retry only after the blocker is addressed. Do not retry integrity, mismatch or stale-intent errors automatically.

If a batch's commit reply is lost, reconnect and inspect durable progress; invoking copy_next_batch again safely resumes. It may copy the next rows, so it does not promise the same response. If a customer's edit reply is lost, inspect its current value/revision and reconcile user intent; this batch does not add request receipts or claim exactly-once edits. A phase transition uses its request ID and recorded payload to distinguish replay from a new instruction.

Reconciliation uses one SQL statement/snapshot to compare the full current customer population with target defaults. It emits separate missing, extra/orphan, text-mismatch and revision-mismatch rows. Compare nullable text with `IS DISTINCT FROM`. Check non-default rows separately: any before address_book is a gate failure. The target PK prevents duplicate identities; identical text belonging to different customer IDs is legitimate. A malformed staging relation without that PK must be grouped by customer/key to expose duplicate mappings before loading.

The proof obligation through new_writes is: one default per customer, same customer identity, same text including NULL, same revision, no orphan defaults and no named rows. Two equal counts, a finished cursor or a maximum copied ID are insufficient. Do not silently repair a mismatch: identify the phase's authority, inspect the faulty writer, lock the gate exclusively, correct that known row from the authoritative representation, and rerun the complete comparison. After address_book, reconcile target default existence and its revision against the coordinator; frozen legacy text is no longer an expected match.

## Transition gates and recovery

Permitted forward edges are legacy → expanded → new_reads → new_writes → address_book → retired. Only two fallback edges exist: new_reads → expanded and new_writes → new_reads. Expansion is left in place on fallback. No automatic destructive down migration is supplied.

Each transition starts a short transaction, sets the one-second lock timeout, and takes FOR UPDATE on the phase row, without first acquiring its shared lock. This waits for existing supported calls and prevents new ones passing the phase check. After obtaining it, use fresh READ COMMITTED statements to check data. PostgreSQL's [row-lock rules](https://www.postgresql.org/docs/17/explicit-locking.html) support this proposed barrier; its actual two-session schedule remains unverified.

Check the request-ID history under the exclusive gate before checking the expected epoch. If an identical request already succeeded, return its recorded outcome and the current state without reapplying it. If the ID is reused with another expected epoch or target phase, reject `22023`. Otherwise require an exact expected epoch, perform the allowed edge and all its work, increment epoch, record success and commit. Replaying an old successful request does not move the current state backwards.

| Edge | Checks and work performed while gated | Evidence outside the transaction |
|---|---|---|
| legacy → expanded | Create target/progress and the bridge; capture high-water; preserve source rows and accepted orders | Every active writer/reader uses the adopted controlled contract |
| expanded → new_reads | Require finished progress and zero full reconciliation discrepancies; check target PK/FK/CHECK constraints and enabled bridge | V2's target reader has passed fixture comparisons and application compatibility review |
| new_reads → expanded | Keep bridge and source; restore V2's legacy read route; preserve progress and target data | Investigate the read failure before another advance |
| new_reads → new_writes | Reconcile again; remove bridge; switch V2's write route atomically; V1 calls become rejected by phase | V2 compatibility binary deployed to all required processes; V1 retired from routing, jobs and retry queues; draining calls alone is not proof of deployment readiness |
| new_writes → new_reads | Require zero discrepancies and no named rows; restore bridge before allowing V1; V2 resumes original-field writes | The retained application binary understands the compatibility route; failure was not corrupt source data |
| new_writes → address_book | Reconcile; explicitly close the fallback window; stop mirroring and enable named addresses | Product/operator accepts loss of the old single-address application's feature compatibility |
| address_book → retired | Validate target default/coordinator invariants; replace V1 bodies with rejection stubs; retire copy/legacy helpers; DROP only delivery_address, using RESTRICT; retain coordinator, phase and history | Inventory views, functions, cached/prepared queries, reporting/import jobs and supported release versions; prove no supported caller needs the old column |

These external evidence items are operator/deployment checks, not booleans a database can certify. A phase change can enforce rejection of an old client; it cannot prove the operator has removed every old application instance. In a real deployment, allow an observation period based on actual job/retry lifetimes, and record the evidence. Do not invent a universally safe number of minutes or releases.

Use transactional DDL for this fixture. [ALTER TABLE documentation](https://www.postgresql.org/docs/17/sql-altertable.html) explains that lock requirements vary and the default is ACCESS EXCLUSIVE. The owner must not use CASCADE to make an unexpected dependency disappear. A timeout or dependency error means rollback and investigation, with no successful step record. Locks held by an out-of-contract reader can still prevent retirement.

Distinguish four recoveries:

- **Transaction rollback:** an uncommitted failed copy or transition leaves no partial effects from that transaction.
- **Application fallback:** retain the expanded schema and move through an allowed fallback edge while both representations still agree and only single-address behaviour is supported.
- **Forward repair:** diagnose and fix the current model after the fallback boundary. Merely retaining the old column does not make it current or make an old application understand multiple addresses.
- **Backup restoration:** recover a separately verified database state and account for intervening writes and external effects. This batch neither implements nor verifies it; O15 needs its own lab. GitLab's [migration style guide](https://docs.gitlab.com/development/migration_style_guide/) provides an operational example of distinguishing forward fixes from development rollback.

The chosen fallback ends on entering address_book, before DROP. A first target-only default edit makes the retained text stale; a first named address adds information the old application cannot represent. Re-adding a dropped column or selecting one address arbitrarily cannot recover the old application's promised behaviour.

## Lesson briefs

### 39 — Which copy is allowed to change?

Prerequisites: lessons 06, 17, 23, 26 and 30. Give readers the starting schema and restricted caller functions. Outcome: predict which representation each caller uses and demonstrate that a failed synchronized write leaves both copies unchanged.

Worked sequence: customer 1 changes address through V1 in legacy; expand; a V1 edit and V2 compatibility edit both reach the target; creating customer 5 creates a default there; clearing customer 3 preserves a NULL default. Leave untouched legacy rows missing until lesson 40. Explain why this is permitted during expanded. Show two independent commits as a deliberately broken comparison, then the one-way bridge with an injected target CHECK failure. Ask for predicted source/target revisions before execution.

Failure/repair task: a learner points V2 directly at the target while V1 still updates the original. They must identify the two authorities, restore the compatibility write route and reconcile the affected default from the original under a gate. Adding an opposing trigger is not an accepted repair.

Independent transfer: a helpdesk replaces one contact email on a ticket with a contact table. Old callers can replace or clear the primary email; the new UI proposes a secondary contact. Ask which writes are allowed during reversible overlap and what NULL means. Explained answer: map `(ticket_id, 'primary')` deterministically, retain a NULL primary row when cleared, route both primary writers through the old source/bridge, and gate secondary contacts until old-app fallback ends. A missing target row means uncopied; a NULL row means a copied empty preference. An atomic target failure rolls back the original edit. This is a new domain and must have its own fixture rather than reuse shop IDs.

Retrieval: after lesson 40, ask why a trigger can protect new edits but leave untouched records missing; after 41, ask why a compatibility function can change its internal write direction without changing its signature. Source grounding: Stripe's overlap and GitHub's trigger-cost counterexample. Acceptance rows SE01–SE04, SE09, SE15, SE18.

### 40 — Has every current value actually moved?

Prerequisites: 39, 17, 30 and 31; replay discussion refers to 32. Start with an independently seeded expanded schema and bridge. Outcome: resume a stopped copy and produce a reconciliation result that names the wrong identities/values, even when row counts match.

Worked sequence: process IDs 1–2, interrupt a later batch before commit, edit customer 2, clear customer 3 and create customer 5, then resume. Predict cursor and values at each checkpoint. Contrast a stale cached copy with a source-row-locked copy. Finish with four legacy IDs plus the newly created customer, exact nullable values/revisions and unchanged order 501. Use the deliberate duplicate text for customers 1 and 4 to expose a text-based mapping error.

Failure/repair task: an owner-only corruption fixture swaps two target texts while preserving counts and revisions. A finished job must not pass the read gate. Learners report the mismatching IDs, name the current authority, fix those known rows under the exclusive gate and rerun the complete reconciliation. A second fixture attempts duplicate mapping in a keyless staging relation; detect it before INSERT, and show the production PK rejects duplicate identity.

Independent transfer: migrate sensor thresholds from `devices` into `(device_id, 'alarm')` settings. Device 7 is copied at revision 3; its user then sets revision 4, value 80. A delayed cached revision-3 job holds value 70; another device has NULL. Ask what the correct copy does and whether equal row counts finish the job. Explained answer: the official copier locks and rereads the source before copying; a defensive revision guard must not replace 4 with 3. NULL is a preserved setting, not absence. Compare IDs, nullable values and revisions; duplicates/missing mappings and equal-version disagreements block completion. A rolled-back batch cannot advance the cursor. A newer target than a currently locked source is an incident, not an ordinary retry.

Retrieval: explain why a high-water mark bounds work rather than proving completeness; explain how pausing the batch affects trigger work; revisit those answers in 41's cutover review. Source grounding: GitLab background migration finalization and PostgreSQL transaction/locking semantics. Acceptance rows SE05–SE10, SE15, SE18.

### 41 — When can the old field disappear?

Prerequisites: 39–40, 17, 29 and 32. Start from an independently seeded, reconciled expanded schema with finished progress. Outcome: justify each cutover with evidence, perform a reversible read/write handoff in a fixture, and identify the earlier point where old-application fallback ends.

Worked sequence: reject read cutover on a deliberately missing default, repair and advance; read through V2 while V1 can still edit; advance to new_writes and reject an old caller before mutation; edit through V2 and observe the mirror; demonstrate fallback to new_reads; advance again under a new transition request ID; enter address_book, add `work`, edit the default, and observe frozen legacy text. Only then remove the old field after dependency checks. Predict which operations still work at every stop. Replay a completed transition request without accidentally restoring its old phase.

Failure/repair task: demonstrate an unexpected dependent view preventing RESTRICT removal and a pending native lock-timeout schedule. In the fixture, remove only the deliberately introduced dependency after identifying it. Do not prescribe DROP CASCADE. After address_book, a proposed old-client fallback must be rejected even if the column still exists; explain a forward fix rather than discarding named addresses.

Independent transfer: a subscription system moves one invoice recipient into a recipient list. After entering its list-only phase, a customer adds a second recipient and changes the primary. An engineer proposes reinstalling the old binary because the old column remains. Explained answer: the old field is no longer a complete/current representation, so fallback is already unsafe. Before that boundary, a verified mirror and gated handoff allowed fallback. After it, repair the list-aware system or design a separate recovery process; choosing a recipient silently loses intent. Historical invoices retain their accepted recipients. A database backup restore is a separate recovery operation with its own reconciliation obligations.

Retrieval: one week later, give a fresh phase/data snapshot and ask for the next safe action, its evidence and its failure outcome. Ask whether DROP is always the first irreversible boundary. Source grounding: Stripe's staged retirement and GitLab's removal/recovery guidance. Acceptance rows SE10–SE18.

## Implementation handoff and course integration

Future article paths: `articles/39-synchronized-representations.md`, `articles/40-migration-reconciliation.md`, `articles/41-retiring-old-contracts.md`. Matching lab directories will each contain `README.md`, `setup.sql`, `solution.sql` and `transfer.sql`. Supply explained transfer answers in each lab README; the independent transfer scripts contain their own schema/fixtures. No learner must run a previous lab to initialize a later one.

39's solution expands and installs the bridge. 40's solution defines copy/reconciliation and includes explicit calls for the successful path. 41's solution defines the phase-specific function bodies and precondition queries; ordered transitions are driven by a proposed `labs/41-retiring-old-contracts/migration.mjs`, exporting `runTransition`. A proposed `tests/verify-schema-evolution.mjs` follows the existing flat `tests/verify-*.mjs` convention and provides internal `runCopyBatch`, `reconcileDefaults` and `runNativeSchedules` checks. It accepts mutually exclusive `--embedded` and `--database` modes; the latter requires the existing `COURSE_DATABASE_URL` disposable-database convention and never provisions a server. Static successful-state and expected-failure cases belong in `tests/cases.json`; the dedicated checker covers dynamic transitions, roles and native orchestration, following the observer/deadline pattern in `tests/verify-sessions.mjs`. Use only the existing PGlite/pg dependencies. Deterministic injected failures remain owner-only fixtures, never public bypass parameters.

The helper must validate known transition edges and request payloads, maintain transactional history, select phase-specific SQL bodies, and offer a deadline/cancellation path for every wait. The lesson must show the relevant SQL and explain the locks; do not hide the migration's reasoning inside JavaScript. Constraint/role checks can use the existing adapters, but native connection identity, waiting and deployment claims require their own evidence. Revisit each lesson's prediction at the next session; use the changed-domain transfer after about a week and a fresh phase/failure diagnosis after about a month, following the course's flexible review convention.

When implementation is separately authorized, update article/lab navigation, `SOURCES.md`, `REVIEW.md`, `VERIFICATION.md`, `NEW_FILES.md` and publication records consistently with the repository's conventions. Add O07/O08's narrower practiced objectives only when actual exercises and results support them. Do not promote O15 or claim production migration scale. This research change adds only links in README/course map and these two documents.

## Acceptance matrix

This is a future implementation acceptance contract. The small research probe in the log supports selected SQL mechanisms only; no row below is a completed lesson acceptance test. E means future embedded/fixture verification, N means future native multi-session verification, D means external deployment evidence, and R means reader review.

| ID | Scenario and required observation | Planned evidence |
|---|---|---|
| SE01 | Exercise every V1/V2 create/read/default-write/list/named-write operation against every phase-table cell; allowed operations return the prescribed values, denied operations make no changes | E; R |
| SE02 | V1 and V2 compatibility writes synchronize text/revision; duplicate address text across customers stays separate; default NULL is a real row | E; probe P1/P3/P4 support mechanisms |
| SE03 | Inject target CHECK failure during an original write; original text/revision and target all roll back | E; probe P2 |
| SE04 | Direct client DML and unauthorized function calls fail; owner injection is the only corruption route; legacy calls reject before references to removed columns | E; N role connections |
| SE05 | Roll back mid-batch, then resume and repeat after completion; progress never outruns committed rows; newly inserted IDs above/below cursor are covered by bridge | E; probe P3/P4 covers above-cursor case |
| SE06 | Edit wins source lock before copy, and copy wins before edit; final target equals the latest committed source in both orders | N schedule N1; E stale-cache contrast P5 is not this proof |
| SE07 | Two copy workers contend on one progress row; no skipped rows, duplicated identities or false completion after rollback | N schedule N2 |
| SE08 | Detect missing/default orphan, same-count text swap, revision mismatch and duplicate staging mapping; reject duplicate target key and orphan FK | E; P6/P7 support a subset |
| SE09 | Equal-version/different-value or newer-than-locked-source conflict aborts copy and cursor; no silent overwrite; stale user revision does not overwrite a newer edit | E; N for waiting edit |
| SE10 | Finished cursor with one discrepancy cannot switch reads; fresh gated reconciliation is required, including new arrivals and premature named rows | E; N schedule N3 |
| SE11 | New reads coexist with original writes; new-write handoff drains a prior call, rejects a later V1 call, and begins atomic target-to-original mirroring | E; N schedule N3; D fleet readiness |
| SE12 | Both permitted fallback edges work without dropping target data; no fallback from address_book/retired; second address and target-only edit expose loss of old compatibility | E; D readiness; R explanation |
| SE13 | Replay an identical transition request, including after a later transition: no repeated DDL or backwards move; altered payload/stale epoch rejected; failed transition has no success record | E; N ambiguous-outcome follow-up |
| SE14 | Dependency prevents RESTRICT removal; unrelated reader blocks DDL and timeout rolls back phase/history; retry after blocker ends; post-retirement V2 still operates | E dependency; N schedule N4; D caches/jobs |
| SE15 | Accepted order 501's address never changes across edits, copying, cutover, fallback and removal | E; P8 covers pre-cutover changes only |
| SE16 | Explain rollback, app fallback, forward repair and backup restore against a fresh failure; do not infer restore safety from a successful DDL rollback | R; O15 implementation still separate |
| SE17 | Independent transfer in each lesson predicts outcome before execution and explains a new domain without shop IDs or copied solution | E transfer fixtures; R learner review |
| SE18 | Pause copier while foreground writes continue through bridge; report extra write/lock cost; no throughput, zero-downtime or deployment claims inferred from the embedded fixture | E logical behaviour; N/D performance pending |

### Native schedules to implement later

Use two persistent worker connections and a third observer, each with a distinct application_name and PID. Set finite statement deadlines; use observer `pg_stat_activity`/`pg_blocking_pids` evidence before releasing a blocker. Do not use elapsed sleeps as proof of a wait. Cancel/rollback/close every participant in finally blocks. Do not start a database as part of this research.

- **N1, edit versus copy:** A starts an original-field edit and holds its customer lock; B starts the two-row copy and is observed waiting on A. Commit A; B must copy the new value/revision. Reset, hold B after customer locking but before copying, start A and observe A waiting. Commit B then A; the bridge must leave the final target at A's new revision. Repeat the first ordering with A rolling back. The observer validates rows only after both finish.
- **N2, two copiers:** A holds the copy-progress lock after selecting a batch. B invokes copy_next_batch and is observed waiting. First commit A and observe B continue at the next cursor; reset and roll back A, then observe B do the uncommitted batch. Verify full reconciliation, not just cursor values.
- **N3, phase handoff:** A begins a V1 call, holding the shared phase gate through transaction end. B requests new_reads → new_writes and waits on A. Commit A; B reconciles the latest rows and commits. A fresh V1 call must reject; V2 must mirror successfully. In a second run hold B's exclusive gate first, start V1, observe it wait, then commit B and require rejection. An injected mismatch under the gate must abort B and leave the old phase usable. A matching completed-step retry must not change state.
- **N4, destructive DDL:** In address_book, an owner-only A reads customers in a long transaction without the application gate. B tries retirement; after the phase lock it waits for the DDL lock and hits the one-second timeout. Verify no dropped field, phase increment or successful history entry. End A, retry under the same previously unsuccessful request ID, and validate retirement. Test the dependent-view rejection separately with RESTRICT. This demonstrates a known blocker, not all production lock behaviour.

Deployment observation, network reply-loss injection, sustained-load behaviour, native races, backup restore and human reader trials remain pending. The handoff is complete when the documents and bounded research evidence agree; that does not make the proposed lessons complete.
