# Author-only curriculum audit

Reviewed 2026-10-19. This is a maintenance record, not a reading route. Private study numbering appears only here and in historical provenance. The course's public structure is defined by questions and concepts in the [map](COURSE_MAP.md).

## Baseline and decision

The source is the local clinic-demo-be study/schema-study-plan-v2.md, read alongside the existing topic inventory, seven articles, six lab guides and tests/cases.json. The earlier discovery record remains in [repository evidence](REPOSITORY_EVIDENCE.md). Source-study depth notes were checked for relationship gaps; their assertions are prompts for verification, not technical authorities.

The source plan is the minimum educational baseline, not the course boundary. Its table names, implementation choices, strict module sequence and one-sitting expectation do not transfer to the course. The original application remains unchanged.

The table below maps every named concept, exercise and domain question in the ten-module plan (including both parts of 8). Rows are narrower objectives, not declarations that a whole module is taught. Status is supported by the [inventory](TOPIC_INVENTORY.md); the last column specifies the remaining lesson or exercise. Product decisions become comparative case studies rather than prescribed answers.

## Source-study cross-reference

| Source | Learning objective or exercise | Destination IDs | Current evidence and remaining work |
|---|---|---|---|
| 1 | Select data types | F04, F11, F12 | Lab 07 practises integer/text input and cast failure; broad type selection and enums/domains remain planned. |
| 1 | Explain NOT NULL, UNIQUE and scoped/composite uniqueness | F07, F09, F10 | Labs 07 and 09 practise required values, duplicate boundaries and NULL uniqueness policies. Tenant authorization remains separate. |
| 1 | Distinguish defaults, omitted input and explicit NULL | F05, F06 | Lab 07 compares stored values after omitted input, DEFAULT, explicit NULL and empty text. |
| 1 | Reject a conditional referral row, repair it, then insert successfully | F07, B13 | Negative amount CHECK practised in lab 06; conditional-row rule and repair exercise planned in an order/delivery setting. |
| 1 | Represent money in integer minor units and examine alternatives | D05, D06 | Labs 14/15 use exact cents, NUMERIC conversion/division and a declared precision policy. Floating-point comparisons and broader rounding policies remain planned. |
| 2 | Explain REFERENCES and deletion cascade | R01, R08, R09 | Practised in labs 01 and 04; retain existing lessons. |
| 2 | Distinguish catalog records from growing transaction records and choose keys | R07, F08, F14 | Labs 27–29 use stable variant codes, scoped offers and separate order/line keys. The key choice follows the business rule. |
| 2 | Trace one event's patient, service/course and location relationships | R03, R04, R06, R14 | Lab 09 practises membership grain; labs 10/11 add role-specific joins and report grain. Independent multi-fact schema design remains planned. |
| 2 | Reject an event without membership/access, create prerequisite membership, then accept | A10, B10, B14 | General role-guard gap practised in lab 02; membership workflow and auto-creation trace still planned. |
| 3 | Derive a stored generated total and reject a direct write | D01, D05 | Planned; order amounts supply the independent example. |
| 3 | Explain a view versus a stored table and compare a ledger view with its underlying join | D02, Q02, Q08, Q09 | Labs 10/11/14 compare joined facts, repaired totals, live views and materialized refresh. A full ledger model is not claimed. |
| 4 | Read a PL/pgSQL function and its BEFORE INSERT/UPDATE attachment | B03, B05, B09, B16 | Initial trigger mechanism practised in lab 02; independent function writing and timing variants planned. |
| 4 | Distinguish NEW and OLD | B04 | NEW explained; OLD and TG_OP lab planned. |
| 4 | Update a row and inspect an automatic timestamp | B15, D08 | Planned; separate updated_at from an audit history. |
| 4 | Insert conflicting owner input and inspect trigger-derived ownership | B06 | Practised in lab 03, including omitted input and stale copies. |
| 5 | Explain API exposure, privileges and why row policies matter | A05, A06, A07, A11 | Local privileges/RLS in labs 23–26; draft 34 adds exposed-schema/grant/policy comparisons. SQL checks passed; live Data API verification is pending. |
| 5 | Distinguish USING and WITH CHECK | A07 | Planned; separate SELECT/INSERT/UPDATE/DELETE role tests. |
| 5 | Trace login, JWT identity and auth.uid(); compare authenticated calls with editor execution | A01–A04, A11, A13 | Explained in draft 33 with an implemented integration checker; actual Auth/API and editor/helper observations remain pending. |
| 5 | Hand-trace staff/admin visibility through membership and identify permissive placeholder policies | A07, A10 | Planned; replace permissive teaching policies and verify both allowed and forbidden rows in a disposable project. |
| 6 | Compare invoker/definer execution identity and when RLS can be bypassed | A08, A09 | Planned; verify ownership, privileges, search_path and caller role rather than assuming unconditional bypass. |
| 6 | Reject a cross-tenant pair inside a privileged function; distinguish role validity from authorization | A09, A10, B01, B10 | Role validation example exists; cross-tenant privileged-write lab planned. |
| 7 | Follow login → request identity → privileges/policy → visible rows | A13, O10 | Drafts 33–34 supply a standalone multi-user/store trace; SQL-only policy evidence exists, live end-to-end execution remains pending. |
| 8a | Verify happy path and owner role rejection by execution | B10, O14 | Labs 01/02 cover simplified cases; original application verification is not claimed. |
| 8a | Verify branch isolation, cross-tenant rejection and admin visibility | A07, A10, A13, O14 | Planned identity matrix with explicit successful and rejected operations. Supabase run deferred. |
| 8b | Evaluate whether a referring person should be free text or a separate table | R07, R13, D03, D12, D13 | Planned contact/catalog modelling comparison; course does not settle the clinic's product decision. |
| 8b | Evaluate whether a visit's existence means completed and paid | B14, D12 | Planned order/reservation lifecycle exercise with draft, fulfilled and paid states. |
| 8b | Evaluate catalog selection and its day-to-day workflow | R07, D04, D07, D12 | Lab 14 reports from historical amounts. Labs 28–29 select a store offer and write accepted terms. Price precedence and the clinic workflow remain open. |
| 8b | Evaluate shared identity across branches versus separate identities | F09, R04, A10, D12 | Planned tenant/member identity comparison; no mandatory clinic policy. |
| 9 | Create versioned migration files and test locally/staging before production | O07, O21 | Lab 17 runs versioned steps on an existing-data fixture locally. Empty-application replay, staging and deployment tooling remain planned. |
| 9 | Keep migration history reviewable and compare intended versus actual schema | O07, O08 | Lab 17 inspects schema/history after success and rollback. Drift detection and migration-tool integration remain planned. |
| 9 | Evaluate adding columns/tables/indexes/checks, including locks and existing data | O01, O07, O09, O19 | Lab 17 tests additive column/check validation and a blocked ALTER TABLE. Indexes, other DDL and production-scale measurements remain planned. |
| 9 | Backfill before stricter constraints; handle renames and type changes compatibly | O07–O09 | Lab 17 preserves old/new SQL callers during an additive change. Renames, type changes and removal bridges remain planned. |
| 9 | Handle destructive changes and practise restoring data | O08, O15 | Planned disposable restore rehearsal, distinct from transaction rollback. |
| 9 | Introduce an appointment feature with relationships and safety rules together | D14, O07, O14, O21 | Planned reservation migration case study; both structural changes and validators require migration review. |
| 10 | Distinguish structured database rejection from a transport failure | B08, O12, T13 | SQLSTATE and lost-response distinction introduced; API comparison planned. |
| 10 | Map a rejection to a readable message and recovery path | O10–O12, O21 | Planned conceptual API/UI handoff; framework-specific frontend implementation remains outside core scope. |

## Beyond the source plan

The previous inventory already expanded beyond the study plan: query meaning, concurrency, retries, indexes, historical snapshots and operational concerns were listed, mostly without lessons. This pass keeps all 107 stable IDs and adds 25 groups rather than claiming those existing plans are finished.

| Missing depth found | Added IDs | Why it belongs |
|---|---|---|
| Quoting, casting and generated keys | F15–F16 | Readers must be able to write and interpret statements independently. |
| Composite references and referenced-key updates | R15–R16 | The initial single-column deletion examples do not cover all relationship design. |
| Ordering/paging, predicates, HAVING/FILTER, CASE, sets, CTEs, recursion, windows and text matching | Q13–Q21 | Querying needs a full route, not incidental SELECTs inside trigger examples. |
| Ordinary SQL functions versus PL/pgSQL functions | B16 | A trigger function should not be the reader's entire model of a database function. |
| Transaction retries and explicit/optimistic locking | T14–T15 | A single successful update is insufficient concurrency evidence. |
| Authenticated request synthesis | A13 | Individual security concepts need a complete trace and role matrix. |
| Dependencies/normalization and temporal overlap | D13–D14 | Model quality and booking rules extend beyond the source schema's chosen tables. |
| Imports, runtime query plans, maintenance, observability, safe query parameters and change rehearsal | O16–O21 | Readers need to operate and integrate what they build. |

The [PostgreSQL tutorial](https://www.postgresql.org/docs/17/tutorial.html) was used to check beginner prerequisites; the [SQL manual contents](https://www.postgresql.org/docs/17/sql.html) supplied an independent breadth check. These are topic-selection checks, not evidence that every planned lesson or claim is already verified. The [source notebook](SOURCES.md#curriculum-audit-references) records the reference boundary.

This course is not an exhaustive PostgreSQL manual. Specialist extensions, replication operations, sharding, and database administration can become optional routes later. New topics need a learning question, prerequisites and a transfer exercise; the original source repository is not a limit.

## Corrections required when authoring from old notes

Keep educational questions, not unverified assertions. In particular, do not copy claims that the Supabase Data API is a raw direct database connection, that RLS is the only security layer, or that SECURITY DEFINER always bypasses RLS. Verify platform exposure and identity using [Supabase's RLS guide](https://supabase.com/docs/guides/database/postgres/row-level-security); verify function execution identity and safe definitions using [PostgreSQL CREATE FUNCTION](https://www.postgresql.org/docs/17/sql-createfunction.html).

Similarly, do not classify index creation or adding a CHECK as universally safe without examining locks and existing data. Do not infer a secure inner join solely from a non-null FK without considering policies, filters and row visibility. Future lessons must verify these boundaries for the documented engine and role.

## Foundation implementation — 2026-10-20

Three article/lab pairs now teach stored values, row selection and row identity. The [inventory](TOPIC_INVENTORY.md) updates only the demonstrated sub-outcomes; all 132 topic IDs are retained. Basic type choices do not complete time/money modelling, a between-page insert is not a concurrent-session test, and a workspace uniqueness constraint is not access control.

At that foundation checkpoint, joins, aggregation, group filters, reports and a reconciled data handoff were the next batch. Their implementation is recorded below. Learner trials and supported-environment execution remain pending.

## Query and data-handoff implementation — 2026-10-20

Six new article/lab pairs now cover joins, aggregate grain, scalar/existence/set shapes, nonrecursive CTEs, windows, views, reusable reports and a small reconciled import. The two original business briefs from the practical-course plan are implemented with synthetic datasets: the monthly sales/usage report and the CSV handoff.

The [inventory](TOPIC_INVENTORY.md) records narrower outcomes under existing IDs. All 132 IDs remain; no row is promoted to whole-course mastery. Reference examples passed 252 embedded assertions; actual CSV parsing, replay and export/re-import were checked separately. The query pilot is an executed lesson set, not a measured learner trial.

At that checkpoint, concurrent writes/retries, authorization, measured performance, inherited-database repair, migrations, restore and the integrated capstone remained future implementation. The next two pilots are recorded below.

## Concurrency and migration pilots — 2026-10-21

Two new article/lab pairs implement the competing-claim and bounded additive-change pilots. Stock claims transfer to limited seats; booking reminders transfer to job attempt limits whose historical value differs from the future default. The migration article includes one short Stripe engineering comparison, with GitLab guidance as supporting context.

Native local PostgreSQL 17.11 passed all 270 single-session assertions and 100 separate live-session assertions, including observed blockers, commit/rollback branches, a complete retry after 40001, interrupted backfill, caller overlap and failed validation/DDL rollback. Reverse suite order also passed. Embedded execution passed the 270 reference assertions. These are execution results, not learner mastery or production deployment evidence.

At that checkpoint all 132 topic IDs remained. Only demonstrated sub-outcomes were promoted in the [inventory](TOPIC_INVENTORY.md). Deadlocks, optimistic locking, HTTP idempotency, authorization, measured performance, full migration deployment/removal, backup restoration and the capstone remained planned. Hosted and reader trials were open; connecting Supabase MCP did not constitute a course test run.

## Practical performance implementation — 2026-10-21

Five article/lab pairs implement execution-plan diagnosis, measured index choices, deep pagination, statistics/maintenance and request query-count/pooling work. They preserve all 132 topic IDs and include independent transfer fixtures. The supplied request module binds values and allowlists sort fragments; it uses existing pg tooling rather than adding a web framework.

The exact result suite passed 301 assertions on embedded and native PostgreSQL. The native checker passed 107 further checks, including repeated plans/timings, one-index write comparison, old-snapshot vacuum observations, complete nested-response equality and actual pool queue/reuse. Reverse suite order and the learner command passed. The Shopify pagination account supplies one short attributed connection; its benchmarks are not copied as course results.

Coverage changes remain narrow: direct Node pooling does not establish Supabase pool modes, parameter probes are not a security audit, and local timing is not production capacity. Authorization, request idempotency, deadlocks/optimistic locking, broader temporal modelling, full migration/restore rehearsal and the integrated capstone remain unfinished. Human learning trials and hosted verification remain separate release gates.

## PostgreSQL access-control implementation — 2026-10-26

Four article/lab pairs add database-role privileges, per-command row policies, protected tenant membership and privileged function/view diagnosis. Every lesson includes a changed setting: dispatch fields, recipient messages, clinic branches or a delivery lookup. All 132 IDs remain; A01/A05–A10 and related sub-outcomes are updated only for the demonstrated local PostgreSQL behaviour.

The reference suite passed 399 assertions across twenty-six labs on embedded PostgreSQL 18.6 and native PostgreSQL 17.11. A separate native checker uses actual restricted logins, wrong-password rejection and forbidden role-switch tests, rather than treating administrator SET ROLE as authentication proof. The [verification record](VERIFICATION.md) contains its final normal/reverse results, cleanup evidence and limits.

These lessons do not complete A02–A04 or A11–A13: auth accounts/profiles, JWT validation, Supabase identity/editor differences, Data API access, onboarding and full request tracing remain planned. The custom-setting experiment explicitly rejects caller-controlled context as identity. Membership revocation is tested against an established snapshot rather than described as universally immediate. Hosted verification and human learning trials remain open.

The [publication queue](PUBLICATION.md#later-branches) now groups the remaining work into authenticated application access, reliable operations, deeper modelling/history, targeted query/rule depth, change/recovery and integration/release. The separate catalog research remains research; this access batch does not modify or certify its proposed models.

## Reliable writes implementation — 2026-11-02

Lessons 30–32 extend the catalog and transaction routes. A learner guards a stale edit, orders two resource locks, and replays a committed receipt under a scoped key. The [inventory](TOPIC_INVENTORY.md#transactions-and-concurrency) advances the demonstrated parts of T09 and T11–T15. Savepoints, external effects, production key expiry and real transport failures remain open. The [verification record](VERIFICATION.md) distinguishes native concurrency, simulated ambiguous delivery and reader evidence.

## Authenticated-access implementation — 2026-11-15

Drafts 33–35 connect Auth identity, direct table authorization and authorized order/receipt recovery. Each supplies its own schema, reference solution, Node caller, changed-setting exercise and return prompts. The [inventory](TOPIC_INVENTORY.md#identity-and-access) advances only explained sub-outcomes of A01–A04, A08, A10–A11 and A13, with related T12–T13/O10/O12 distinctions. A12 onboarding, custom API comparison, request-key expiry and broader lifecycle work remain open.

The user chose repository-only work and hosted placeholders. The new SQL-only checker passed 71 assertions with synthetic claims, and the earlier 496 embedded assertions passed. The separate Auth/API/concurrency/transport checker is implemented but unexecuted. Earlier local access or concurrency evidence cannot be transferred to this new boundary. [Verification](VERIFICATION.md#authenticated-access--2026-11-15), hosted repetition and a real learner attempt remain separate gates.

## Account-lifecycle implementation — 2026-11-16

Drafts 36–38 add explicit post-login profile repair, known-account invitation acceptance with fresh membership episodes, and the distinction between logout, token expiry and current application admission. Each includes independent student, guest or contractor transfer practice. The [inventory](TOPIC_INVENTORY.md#identity-and-access) advances only the named A01/A02/A03/A10/A12 sub-outcomes; it does not claim that signup mail, account recovery, unknown-address invitations or the whole tenant lifecycle are complete.

The implementation follows the committed lifecycle specification while leaving `learning/` and lessons 33–35 unchanged. Separate SQL and client checks run without a service. The live matrix implements provider requests, scoped administrator observations, captured-mail input and native worker/observer schedules, but execution remains pending under the repository-only decision. [Verification](VERIFICATION.md#account-lifecycle--2026-11-16) records exact results and the [publication queue](PUBLICATION.md#account-lifecycle-drafts--2026-11-16) preserves supported-environment and unaided-reader gates.

## Schema evolution implementation — 2026-11-24

Lessons 39–41 extend the additive migration in lesson 17 to representation replacement. O07 gains resumable cross-table copying and value reconciliation. O08 gains a controlled caller handoff, fallback and committed column removal. The three changed-setting exercises use tickets, device thresholds and invoice recipients. O15 restoration remains a separate objective. [Execution evidence](VERIFICATION.md#schema-evolution)

## Backup and recovery implementation · 4 December 2026

O15 now has a recovery-point exercise, a fresh-target restore walkthrough and a later-order reconciliation lab. The embedded suite checks the order identities, historical values and repeat behavior. Native restoration and independent reader trials remain pending. [Verification](VERIFICATION.md#backup-and-recovery)

## Coverage acceptance

- Each source-study objective above has a course destination; unresolved product choices remain comparative exercises.
- Each inventory coverage claim names a narrower outcome and existing evidence. Remaining subtopics stay planned.
- Reader-facing routes require no source repository and distinguish available lessons from intended routes.
- At least one changed-setting prompt and later retrieval opportunity belongs to each route; planned prompts are labelled planned.
- SQL, PostgreSQL and Supabase are separated in the map and authoring contract.
- Execution evidence is tracked by environment, separately from editorial coverage. Hosted testing remains unperformed.

An author's audit is not a new-reader usability test. Public release still requires the trials and supported-environment checks in the [publication agreement](PUBLICATION.md).
