# Publication queue and working agreement

Author material. Readers use the [course map](COURSE_MAP.md) and [available lessons](README.md#available-lessons).

## Accepted direction

Standalone SQL/PostgreSQL course for programmers new to databases; connected short articles and separate labs; local PostgreSQL and Supabase setup routes; publish as the author learns. The clinic is one fictional setting. Real engineering accounts supply attributed comparisons, not invented experience.

The source-study objectives are a minimum baseline, documented in the [author audit](CURRICULUM_AUDIT.md). They do not define public module names, a fixed sequence, or the course's upper limit.

## Current package

The current collection has 45 lessons, 44 independent labs and 132 topic groups. Authenticated-access drafts 33–35 and account-lifecycle drafts 36–38 are repository implementations with bounded SQL checks; the latter also has offline client tests. Live Auth/API, mail, session, native concurrency and hosted checks remain pending for these drafts. Human learner trials, supported-environment checks and release work remain open.

Schema evolution drafts [39](articles/39-synchronized-representations.md), [40](articles/40-migration-reconciliation.md), [41](articles/41-retiring-old-contracts.md) have independent labs, reference solutions, transfers and embedded checks. Before publication, run the native schedules and ask a reader to diagnose a wrong-but-equal row count and name the last reversible phase. [Verification](VERIFICATION.md#schema-evolution)

The [first route](COURSE_MAP.md#the-first-route) remains usable now. The [beginner route](COURSE_MAP.md#the-beginner-route) connects the available foundations and identifies the missing steps. Existing numbers and URLs stay stable.

## Next proposed batch

Rehearse a deployment that combines migration, cutover, fallback and recovery after the native archive drill.

## Backup and recovery drafts

The [lesson specification](research/database-design/backup-and-recovery/Backup%20and%20recovery%20-%20research%20and%20lesson%20specification.md) and [companion research log](research/database-design/backup-and-recovery/Backup%20and%20recovery%20-%20research%20log.md) for lessons 42–44 are finished (3 December 2026). They follow one fictional shop incident with a backup, later accepted orders and an accidental deletion. The three articles, independent fixtures and offline checks are available. The native PostgreSQL 17 dump-and-restore drill and reader trials remain pending.

| Available recovery lesson | Plain-language question |
|---|---|
| [Which point can the shop recover to?](articles/42-recovery-point.md) | What does the backup contain, and what happened after it? |
| [How do we know the restore worked?](articles/43-verifying-a-restore.md) | Can we recover the saved facts, including each order's accepted address, and verify the restored database? |
| [How do we recover a paid order?](articles/44-recovering-a-paid-order.md) | Which newer orders are missing, what independent evidence can recover them, and how do we avoid duplicate charges? |

Before publication, run the two archive restores on native PostgreSQL 17 and retain the target identities, restore exits, exact rows and wrong-address failure. Collect independent reader attempts for all three transfers. A full deployment rehearsal follows this batch. [Offline evidence](VERIFICATION.md#backup-and-recovery)

## First foundation batch

Written 2026-10-20 using the existing article/lab structure. Embedded execution passed; supported-environment and reader trials remain release gates. An article may publish independently once its own checks pass.

| Working article question | Objectives and setting | Required experiment and transfer |
|---|---|---|
| [What value did I actually store?](articles/07-stored-values.md) | F04–F07, F15, Q05–Q07; a shop's product row | Compare omitted input, explicit NULL, empty text and a default; inspect stored values and predicate results. Transfer to a missing reservation contact. |
| [Which rows did I ask for?](articles/08-selecting-rows.md) | Q01, Q13–Q14, Q16, Q21; shop orders | Predict filtered and ordered results, break a tie deliberately and inspect writes selected by WHERE. Group filters (Q15) follow grouping in the next batch. Transfer to a subscription report; introduce pagination and leave concurrent paging depth for later. |
| [What identifies this row?](articles/09-row-identity.md) | F08–F10, F14, F16, R03–R05; workspace members | Test primary keys and scoped duplicates, model a membership junction, distinguish at-most-one from existence, and reconnect to the foreign-key lesson. Transfer to customers joining loyalty programmes. |

For each lesson: provide a worked example before the task, resettable synthetic setup, prediction feedback, accessible hints/solution, a return prompt and evidence-backed inventory updates. Keep its main question manageable; split it if it becomes too broad.

## Query and data-handoff batch — 2026-10-20

The second implementation batch contains six connected article/lab pairs:

| Lesson | Concrete outcome and changed setting |
|---|---|
| [Joins](articles/10-joins.md) | Preserve unmatched customers, distinguish creator/assignee roles; transfer to active club memberships. |
| [Aggregate grain](articles/11-aggregate-grain.md) | Repair multiplied order totals; transfer to usage and receipts. |
| [Query shapes](articles/12-query-shapes.md) | Exercise scalar cardinality, existence, sets and CTEs; transfer to workspace events. |
| [Windows](articles/13-window-questions.md) | Test ties, frames, latest rows and previous values; transfer to meter readings. |
| [Reusable reports](articles/14-reusable-reports.md) | Define a monthly metric, rerun periods, test refunds and denominators; independently report account usage. |
| [Data handoff](articles/15-data-handoff.md) | Parse a retained CSV, record rejections, reconcile facts, replay safely under a single-session policy and test conflicting keys. |

Embedded checks passed 252 assertions across fifteen labs. Actual CSV import, replay and export/re-import were separately checked with the embedded engine. These are reference-execution results; local PostgreSQL, hosted and reader trials remain open.

## Concurrency and migration pilots — 2026-10-21

| Lesson | Concrete outcome and changed setting |
|---|---|
| [Competing claims](articles/16-competing-claims.md) | Reproduce a stale decision, repair it with a conditional claim, observe commit/rollback waits, compare a locking read and restart after 40001; transfer to limited seats. |
| [Compatible change](articles/17-compatible-change.md) | Add a field, interrupt and resume a backfill, preserve old/new SQL callers, roll back failed validation and retry a timed-out schema step; transfer to different historical/new job limits. |

Local PostgreSQL 17.11 passed 270 assertions across seventeen lab suites and 100 additional live-session assertions, also run in reverse suite order. Embedded execution passed the same 270 single-session assertions. The approved temporary native Windows server uses no hosted resources. Hosted execution, Docker setup and reader trials remain unverified. See [verification](VERIFICATION.md).

The migration pilot is one additive change, with a short attributed Stripe comparison. It does not implement a full deployment pipeline, rename/removal bridge or backup restore. The concurrency pilot has no HTTP retry store or external effects. These boundaries keep each learning question concrete.

## Practical performance batch — 2026-10-21

| Lesson | Concrete outcome and changed setting |
|---|---|
| [Query plans](articles/18-query-plans.md) | Preserve exact results while reading estimates, actual rows, loops and buffers; transfer customer lookup diagnosis to deliveries. |
| [Index decisions](articles/19-index-decisions.md) | Compare single/composite/partial/covering candidates, enforce scoped uniqueness and measure write/storage costs; transfer to project tickets. |
| [Deep pages](articles/20-deep-pages.md) | Compare matching offset/cursor pages, preserve ties and inspect changed sort values; transfer to descending channel messages. |
| [Statistics and maintenance](articles/21-statistics-maintenance.md) | Refresh estimates after distribution changes, distinguish vacuum cleanup and observe a retained snapshot; transfer to queued mail. |
| [Request work](articles/22-request-work.md) | Compare 31/2/1 database calls with equal nested results, bind input and observe a pool checkout wait; transfer to active-project task counts. |

The user selected this branch after the concurrency/migration pilots. It follows the accepted performance scope, including pagination, maintenance, pooling and N+1/query counts. It uses the existing pg dependency, a supplied request module and a separate native checker; no framework, dependency or runner refactor was introduced.

Embedded and native PostgreSQL passed 301 reference assertions. Native PostgreSQL 17.11 passed 107 further checks with measured plans, repeated observations, write/storage comparisons and actual snapshot/pool behaviour. Reverse suite order and the learner request command also passed. Results and limits belong in [verification](VERIFICATION.md); no fixed speedup is a mastery claim.

## PostgreSQL access-control batch — 2026-10-26

| Lesson | Concrete outcome and changed setting |
|---|---|
| [Database roles](articles/23-database-roles.md) | Test schema/table/column/sequence grants separately from a profile label; transfer support permissions to dispatch. |
| [Row policies](articles/24-row-policies.md) | Test allowed/forbidden CRUD, implicit checks and policy composition; transfer document ownership to messages. |
| [Tenant membership](articles/25-tenant-membership.md) | Enforce member/read-only/nonmember rights, protect membership changes and reject cross-tenant references; transfer to clinic branches. |
| [Privileged code](articles/26-privileged-code.md) | Compare owner/caller access, repair a broad view/function and temporary-name shadowing; transfer to a restricted delivery lookup. |

The user authorized the next researched batch after performance. This completes a bounded PostgreSQL access foundation using the existing dependencies, ordinary reference cases and a separate actual-login checker. It does not complete the Supabase identity/API route. Administrative fixtures require a disposable local cluster; no hosted resource, dependency or framework was introduced.

The [verification record](VERIFICATION.md) separates role-switched SQL from actual password-authenticated restricted connections, including rejected role switches and the membership snapshot limit. One AWS engineering reference supplies a narrow comparison; the labs remain original synthetic examples. Human learning trials are pending.

## Catalog design batch — 2026-11-02

Use the [three-lesson route](COURSE_MAP.md#the-first-route) and record an unaided attempt at the [training-centre brief](labs/29-order-snapshots/README.md#independent-transfer). Keep the learner's original schema, rejected writes and observed rows. Record the first point of assistance separately from the automated reference results.

## Reliable writes batch — 2026-11-02

Ask a learner to recover from a stale edit, an aborted transfer and a missing receipt. Keep their predictions, observed rows, recovery choices and first use of a hint. Follow the [labs](labs/README.md#reliable-writes-labs) for setup and the [verification record](VERIFICATION.md) for the reference results.

## Authenticated-access drafts — 2026-11-15

| Lesson | Concrete outcome and independent transfer |
|---|---|
| [Request identity](articles/33-request-identity.md) | Separate the verified subject, database role, profile and membership; transfer admissions to library branches. |
| [Authorized requests](articles/34-authorized-requests.md) | Compare allowed CRUD, hidden-row writes, proposed-row rejection and missing privileges; change a clinic-branch reader's draft permission without removing ownership. |
| [Authorized replay](articles/35-authorized-replay.md) | Make actor-owned order acceptance atomic, coordinate membership admission, and recover a receipt after placement permission is removed; transfer to repriced workshop bookings. |

The implementation follows the [authenticated-access research](research/database-design/authenticated-access/Authenticated%20access%20-%20research%20and%20batch%20recommendation.md) and its lifecycle decisions. It uses Node fetch and the existing pg/PGlite dependencies. A separate checker implements the I1–I6, P1–P8, O1–O11 and D1–D8 matrix; I6 is a documentation exercise because anonymous sign-in is disabled. Implemented checks are not recorded execution results.

The user selected repository files only and hosted placeholders. Consequently, this delivery stops at the files and checks available with existing tooling. Seventy-one bounded SQL assertions passed with synthetic identities; the earlier 496-assertion embedded suite also passed. Real Auth/JWT/API requests, independent-session schedules, response-loss experiments, hosted repetition and reader attempts are explicitly pending. No further Docker/WSL setup is part of this batch. The [verification record](VERIFICATION.md#authenticated-access--2026-11-15) records both the evidence and the earlier setup attempt.

Before publication, run the integration matrix on a designated disposable project and record actual database/Auth/API versions, roles, key types, JWT validation settings and observed outcomes. Repeat in a separate hosted project; replace placeholders privately. Preserve predictions and assistance points from a real reader's transfer attempt. Keep these gates open until their own evidence exists.

## Account-lifecycle drafts — 2026-11-16

Lessons [36](articles/36-onboarding-repair.md), [37](articles/37-membership-invitations.md) and [38](articles/38-sessions-and-access.md) implement the [approved specification](research/database-design/authenticated-access/Account%20lifecycle%20-%20research%20and%20lesson%20specification.md). Each has an article, independent setup/solution/transfer, request caller and explained lab. Separate fixture, SQL/client verification and future integration code preserve the earlier runners' scope. The dedicated configuration uses hosted placeholders and a captured-mail template for a later authorized run.

Repository completion does not satisfy publication gates. Execute the 48-case lifecycle matrix with the supported runtime; distinguish manual captured mail from hosted delivery and human receipt. Record provider/API versions, configuration, scoped session observations and three-connection blocking evidence. Preserve unaided transfer attempts for the student, returning guest and contractor. Refresh, account linking, password recovery, unknown-email invitation delivery and broader tenancy remain future work.

## Later branches

The query, concurrency, bounded migration, performance and access lessons have execution evidence, but no human learning-time or comprehension evidence. Have the author attempt them and record effort, help and wrong predictions before publication. Use that evidence when choosing further batches; do not equate passing reference SQL with mastery. Remaining work can be grouped as follows; these groups are scheduling units, not promises that one article covers each group:

| Remaining group | Practical deliverable |
|---|---|
| Authenticated application access | Execute and refine drafts 33–38 on real Auth/API and hosted environments, including captured-mail signup, incomplete onboarding, invitation races and session/removal comparisons. The current fixture administratively confirms synthetic users. |
| Reliable application operations | Savepoint recovery, coordination with external effects and request-key expiry. Labs 30–32 have database/caller evidence; lab 35 adds actor-scoped recovery and a transport-fault checker whose live execution remains pending. |
| Modelling and historical meaning | Extend the catalog batch to remaining relationship rules, type selection, price precedence, calendars and protected history. Choose an example where the change affects an observable business result. |
| Targeted SQL/rule depth | Remaining useful JSON/array, recursive-query, generated-value, function/trigger-event and lifecycle-rule objectives, each tied to a concrete feature rather than engine internals. |
| Change and recovery | Inherited-schema/data repair, broader compatibility/removal changes, interruption/reconciliation and a backup restored into a fresh target with data/permission checks. |
| Integration and release | Capstone checkpoints and changed-domain assessment, deployed workload diagnosis where needed, supported hosted/Docker verification and author/new-reader learning trials. Specialized extensions remain optional and demand-driven. |

Use the [full inventory](TOPIC_INVENTORY.md) for less visible objectives; this queue is a writing priority, not a replacement syllabus.

## Before each article goes public

- Check its stated prerequisites, scope labels, prediction feedback and changed-context answer.
- Run setup twice, then solution and relevant failure cases from a fresh state. Record exact objectives tested.
- Execute on local PostgreSQL and hosted Supabase; record engine, role, date and outcomes. Local native execution is recorded. Access labs currently require local administrative fixtures; their hosted adaptation must be designed and verified before meeting this existing release gate. Supabase MCP being connected is not a dedicated course test run. Embedded tests do not satisfy these two gates.
- Check source attribution, dates, narrow company claims and local links.
- Have the author do the lab and revise in their own voice; retain assistance/source attribution.
- Ask a new reader to follow the material without private conversations and explain a changed example. Record confusion and revise the relevant passage.

Publishing a site, selecting a license, or changing GitHub visibility requires a separate release decision. The 2026-10-26 preflight found this repository already public; this batch did not change its visibility. The original clinic application and private study records are not part of the course export; review author provenance before any further export. Repository visibility does not establish that the teaching-release checks above have passed.

## Learning feedback

After a gap, record a prediction, observed result, explanation and remaining uncertainty. Use this to improve a passage or exercise. A passing SQL test does not prove reader understanding, and a reader's success on one example is not universal mastery.
