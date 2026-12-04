# Course map

Start with a question, then follow its connections. This map describes both available lessons and planned destinations. Article numbers are stable filenames, not a required study sequence.

For the collection's current state, recent batches and verification limits, start with the [repository overview](README.md#current-state). The numbered articles currently run from 00 through 44. The recovery route follows one fictional deletion from snapshot to paid-order reconciliation. Native restoration and reader trials are pending. [Lesson specification](research/database-design/backup-and-recovery/Backup%20and%20recovery%20-%20research%20and%20lesson%20specification.md) · [Research log](research/database-design/backup-and-recovery/Backup%20and%20recovery%20-%20research%20log.md) · [Publication queue](PUBLICATION.md#next-proposed-batch)

## The beginner route

The beginner and query/reporting routes now have lessons. Follow the foreign-key lesson before row identity, where references are used to build memberships. After row identity and joins, the catalog route below introduces dependencies and historical snapshots. Full type selection remains planned.

| Stop | Question and outcome | State |
|---|---|---|
| Read and change a row | What is a table, and which rows will this statement affect? | [SQL onramp](articles/00-reading-the-examples.md) |
| Values and missing information | How do NULL, empty text, defaults and comparisons differ? | [Stored values](articles/07-stored-values.md); wider type selection remains planned |
| Ask a precise question | Filter, order, page and select rows for a write | [Selecting rows](articles/08-selecting-rows.md); continue to grouping below |
| Follow a reference | What does an FK guarantee about a related row? | [Foreign keys](articles/01-foreign-keys.md) |
| Identity and row rules | What identifies a row, and where are duplicates forbidden? | [Row identity](articles/09-row-identity.md); includes memberships and an independent junction-table task |
| Combine facts | Preserve unmatched rows and avoid multiplying totals | [Joins](articles/10-joins.md) → [aggregate grain](articles/11-aggregate-grain.md) |
| Shape and compare results | Choose scalar/existence/set results; rank and compare rows | [Query shapes](articles/12-query-shapes.md) → [windows](articles/13-window-questions.md) |
| Deliver a trustworthy result | Define a report, change its period and reconcile imported facts | [Reusable reports](articles/14-reusable-reports.md) → [data handoff](articles/15-data-handoff.md) |

From there, branch into rules, transactions, access, reporting, or operational work below. A reader with the necessary background can enter at that branch; a prerequisite explains the knowledge needed, not a gate to unlock.

## The first route

This shorter route uses only existing lessons. It explores guarantees and failures; it complements the beginner route above.

[Read the SQL](articles/00-reading-the-examples.md) → [Foreign keys](articles/01-foreign-keys.md) → [Business rules](articles/02-business-rules.md) → [Derived values](articles/03-derived-values.md).

Branch from foreign keys to [Deletion](articles/04-deleting-related-rows.md). Read [Transaction boundaries](articles/06-transaction-boundaries.md) before [Deferred checks](articles/05-deferred-checks.md).

The transaction lab supplies its trigger, so you can observe rollback before learning to write that function. Return to derived values when you want to trace its internals.

After transactions and [CTEs](articles/12-query-shapes.md), continue to [competing claims](articles/16-competing-claims.md), then [a compatible field addition](articles/17-compatible-change.md). These pilots require separate persistent connections.

After query correctness, follow [execution plans](articles/18-query-plans.md) → [index decisions](articles/19-index-decisions.md) → [deep pages](articles/20-deep-pages.md). Branch to [statistics and maintenance](articles/21-statistics-maintenance.md) after transaction snapshots, or to [request work](articles/22-request-work.md) after joins. The request harness uses the existing Node/pg tooling; it adds no web framework.

For access control, follow [database roles](articles/23-database-roles.md) → [row policies](articles/24-row-policies.md) → [tenant membership](articles/25-tenant-membership.md) → [privileged functions and views](articles/26-privileged-code.md). Membership lookups use EXISTS; the revocation exercise also needs transaction snapshots. The local labs compare restricted identities explicitly. Continue to the authenticated-access drafts below for the Supabase request boundary.

For schema design, follow [product and variant keys](articles/27-product-variants.md) → [store offers](articles/28-store-offers.md) → [accepted order lines](articles/29-order-snapshots.md). Start with row identity and joins. Bring transaction boundaries and CTEs to the final write. Finish by [designing a training-centre booking](labs/29-order-snapshots/README.md#independent-transfer) from a brief.

For reliable writes, start with [guarded edits](articles/30-conflicting-edits.md), trace [two transfers in opposite directions](articles/31-lock-order.md), then [recover a committed receipt](articles/32-request-replay.md). Bring the conditional updates and transaction boundaries from lab 16 and the accepted terms from lab 29. The final lab supplies a small Node caller.

For authenticated requests, follow [request identity](articles/33-request-identity.md) → [allowed and denied requests](articles/34-authorized-requests.md) → [authorized receipt recovery](articles/35-authorized-replay.md). Bring roles, membership and privileged functions from labs 23–26; add accepted terms and request replay before lesson 35. Each lab has its own resettable tables and a changed-setting task. These drafts have bounded SQL evidence only. The [Supabase environment guide](supabase/README.md) and separate integration checker are supplied for later live verification; no running stack is needed to read the lessons or run the SQL-only check.

Continue the authenticated route through [profile repair](articles/36-onboarding-repair.md) → [membership invitations](articles/37-membership-invitations.md) → [sessions and access](articles/38-sessions-and-access.md). First separate account creation from an incomplete display row, then create one authorized membership episode, then distinguish removing that episode from logging out. These independent fixtures use the [lifecycle environment](supabase/account-lifecycle/README.md); importing a shared caller does not require another lab's installed tables. SQL-only and offline client evidence is separate from pending live provider, mail and concurrency verification.

For safe V1-to-V2 database migration, continue from [compatible change](articles/17-compatible-change.md) to [keeping both formats current](articles/39-synchronized-representations.md) → [copying and reconciling existing data](articles/40-migration-reconciliation.md) → [switching callers and retiring the old format](articles/41-retiring-old-contracts.md). Bring version checks from lesson 30 and accepted snapshots from lesson 29. The SQL exercises are available; native concurrency and a full deployment rehearsal remain pending. Backup and recovery should precede that full rehearsal so its failure scenarios have a recovery procedure.

## Apply the lessons in a research guide

The [research collection](README.md#research-guides-and-experiments) develops longer application journeys around the same mechanisms. These are related readings with their own evidence boundaries. Their breadth does not automatically count as completed lesson coverage in the topic inventory.

- **Selling and accepting terms:** start with [product variants](articles/27-product-variants.md), [store offers](articles/28-store-offers.md) and [order snapshots](articles/29-order-snapshots.md). The [catalog and billing guide](research/database-design/catalogs-and-billing/How%20commerce%20platforms%20model%20catalogs%20and%20billing.md) connects those identities to stock and invoices. Add [competing claims](articles/16-competing-claims.md) and [replay](articles/32-request-replay.md) before the [offers and pricing journey](research/database-design/personalized-offers-and-pricing/How%20business%20apps%20personalize%20offers%20and%20prices.md), whose full checkout protocol remains proposed.
- **Files and changing access:** bring [relationships](articles/10-joins.md), [membership](articles/25-tenant-membership.md) and [version checks](articles/30-conflicting-edits.md) to the [file-storage guide](research/database-design/file-storage-and-transfers/How%20file%20platforms%20store%20transfer%20and%20isolate%20data.md). The [identity and sharing guide](research/database-design/identity-permissions-and-sharing/How%20business%20apps%20model%20identity%20permissions%20and%20sharing.md) then develops inherited/direct access, moves, removal and rejoining, with a PostgreSQL/SpiceDB comparison.
- **Work that continues beyond one request:** revisit [transaction boundaries](articles/06-transaction-boundaries.md) and request replay, then follow the [workflow and approval guide](research/database-design/business-workflows-and-approvals/How%20business%20systems%20run%20workflows%20and%20approvals.md). Track which local facts commit together and which external obligations still need reconciliation; its vendor effects are simulated.
- **Practice, feedback and progress:** use [row identity](articles/09-row-identity.md), [aggregate grain](articles/11-aggregate-grain.md), accepted snapshots and version checks in the [learning-assessments guide](research/database-design/learning-assessments-and-progress/How%20learning%20apps%20store%20practice%20feedback%20and%20progress.md). Continue to [AI practice and coaching](research/ai-practice-and-coaching/README.md) for the proposed generation/evaluation pipeline. The first guide uses controlled evaluation fixtures; the AI bundle has no successful live model outputs yet.
- **Signed-in application requests:** read the [authenticated-access design](research/database-design/authenticated-access/Authenticated%20access%20-%20research%20and%20batch%20recommendation.md) and [implementation/lifecycle decisions](research/database-design/authenticated-access/Authenticated%20access%20-%20implementation%20decisions%20and%20lifecycle%20research.md) alongside lessons 33–35. The lesson files now implement the researched route, while live Auth/API, native concurrency, hosted and reader verification remain pending.

- **Replacing a live data structure:** build on [compatible change](articles/17-compatible-change.md), [version checks](articles/30-conflicting-edits.md) and [accepted snapshots](articles/29-order-snapshots.md) with the [schema-evolution specification](research/database-design/schema-evolution/Schema%20evolution%20-%20research%20and%20lesson%20specification.md) and [research log](research/database-design/schema-evolution/Schema%20evolution%20-%20research%20log.md). Work through [39](articles/39-synchronized-representations.md) → [40](articles/40-migration-reconciliation.md) → [41](articles/41-retiring-old-contracts.md) to synchronize the two copies, check each default and retire the original column.
- **Recovering after a committed deletion (42–44).** Once lesson 41’s shop accepts multiple addresses, which orders could it recover from a morning dump? Predict the snapshot in [42](articles/42-recovery-point.md), verify the restored rows in [43](articles/43-verifying-a-restore.md), then use a surviving receipt and charge record to account for the later order in [44](articles/44-recovering-a-paid-order.md). [Lesson specification](research/database-design/backup-and-recovery/Backup%20and%20recovery%20-%20research%20and%20lesson%20specification.md) · [Research log](research/database-design/backup-and-recovery/Backup%20and%20recovery%20-%20research%20log.md)

## The wider course

Topic IDs refer to the [inventory](TOPIC_INVENTORY.md), which records the narrower objectives actually covered. A route below can contain several short articles and labs.

| Route | Destination and topic families | Prior knowledge | State |
|---|---|---|---|
| Values and identity | Select types, distinguish missing values, define keys and row constraints; F, Q05–Q07, B13 | Reading simple statements | Lessons on stored values and identity; wider types and modelling depth planned |
| Relationships and modelling | Cardinality, junctions, optional references, deletion, normalization; R, D03, D13 | Keys and row meaning | Foreign keys, deletion, membership, candidate keys, update anomalies and store-scoped offers |
| Query meaning and reporting | Joins, grouping, subqueries, CTEs, windows, sets and pagination; Q | Values and basic SELECT; relationships for joins | Lessons on filtering, joins, grouping, subqueries/sets, CTEs, windows and reusable reports; recursion and specialized query depth remain planned |
| Rules and automation | Constraints, functions, trigger events, derived values, transitions; B | Writes, constraints; lookups for cross-table rules | Lessons on validation and derivation; remaining coverage planned |
| Transactions and concurrency | Atomic groups, deferral, counters, locking, isolation, retries; T, R11 | Writes and constraints; CTEs for the claim | Rollback, deferral, competing claims, version checks, ordered transfers, bounded retries and database-only receipt replay. Savepoints and coordination with external services remain planned |
| Identity and access | Authentication, privileges, RLS, function execution identity, tenants; A | Filtering, relationships/EXISTS; snapshots for revocation; functions/views for helper checks | Local grants, row-policy matrices, membership and privileged code; authenticated-request drafts with live verification pending. Account lifecycle drafts now explain profile repair, recipient-bound invitations and sessions; live verification remains pending |
| Data over time | Generated values, views, snapshots, exact money, calendars and audits; D | Expressions; joins and grouping for reports | Historical price reporting and capture, exact minor units, period boundaries and views. Wider lifecycle and calendar rules remain planned. |
| Performance and recovery | Indexes, query plans, statistics, pooling, imports, backup restoration; O01–O06, O15–O19 | Queries; transactions for locks, cleanup and recovery | Lessons on plans, measured index choices, pagination, statistics/maintenance and request/pool work; 42–44 add recovery exercises. Native restoration, specialized indexes and deployment-scale tuning remain open |
| Evolution and integration | Versioned migrations, compatibility, APIs, safe parameters, useful errors; O07–O14, O20–O21 | Constraints, transactions and locks; access for API work | Additive migration with old/new SQL callers; table-request and RPC drafts with live checks pending. Lessons 39–41 exercise representation replacement and column removal. Deployment overlap, restore and custom API implementation remain open |

The scope is application-focused SQL/PostgreSQL, from foundations through maintaining a database-backed service. Full database administration, replication, and sharding are optional future case-study directions, not hidden requirements for finishing this course. The inventory can grow when new learning questions justify it.

## Prerequisites and connections

Solid arrows mean prior knowledge. Dotted arrows mean a later application or a useful revisit, not another prerequisite. Nodes describe knowledge, including planned knowledge, rather than claiming finished articles.

```mermaid
flowchart TD
  V["Values and basic statements"] --> K["Keys and row rules"]
  V --> Q["Filtering and ordering"]
  K --> R["Relationships"]
  Q --> J["Joins and grouping"]
  R --> J
  K --> T["Transactions"]
  R --> D["Deletion"]
  T --> F["Deferred checks"]
  D --> F
  Q --> B["Functions and triggers"]
  R --> B
  Q --> A["Roles and RLS"]
  R --> A
  A --> S["Function security"]
  B --> S
  J --> W["Views and reporting"]
  J --> P["Indexes and query plans"]
  T --> C["Concurrency"]
  T --> I["Request retries"]
  K --> M["Safe migrations"]
  T --> M
  B -. "revisit effects rolled back" .-> T
  W -. "revisit stored versus computed" .-> B
  C -. "concurrent duplicate requests" .-> I
  A -. "apply tenant boundaries" .-> I
  P -. "apply lock and workload knowledge" .-> M
```

For the advanced branches, learn concurrency before implementing concurrent retry deduplication; learn privileges and functions before definer functions. These are deeper applications of the basic request-boundary question, not prerequisites for reading that initial explanation.

## Follow a question across settings

| Start here | Return in a different setting | What to explain |
|---|---|---|
| Shop: stock is NULL, zero or omitted | Reservations: contact is missing or empty | Inspect stored values before choosing a fallback or a constraint; available lab 07 transfer |
| Shop: order filters return extra rows | Subscriptions: renewals include missing dates | State inclusion and ordering rules, then predict exact rows; available lab 08 transfer |
| Workspace: handles repeat across workspaces | Loyalty: card codes repeat across programmes | Separate pair identity from scoped business uniqueness; available lab 09 transfer |
| Clinic: an FK accepts an existing receptionist | Shop: a customer exists but is suspended | Why existence does not prove eligibility; available FK transfer prompt |
| Clinic: a profile changes after validation | Library: a borrower becomes inactive | Which later writes affect the chosen rule; available validation transfer prompt |
| Clinic: a note keeps an old owner | Shop: an old order keeps a shipping address | Whether the copy is stale or intentionally historical; available derivation transfer prompt |
| Clinic: deleting a patient affects visits | Team: deleting a membership | Which direction the relationship runs; available deletion variation |
| Import: references are temporarily missing | Shop: import orders and items together | When validation runs and what happens if repair never occurs; available deferral prompt |
| Clinic: invoice failure undoes a table counter | Stock: a rejected reservation undoes its decrement | Locate all writes inside the boundary; available lab 16 failed-statement probe |
| Shop: two callers claim the last item | Sessions: two callers each request two seats from three | Observe blocking and preserve the quantity rule; available lab 16 transfer |
| Bookings: add reminder preferences | Jobs: historical attempt limits differ from the new default | Preserve explicit choices, reconcile and validate; available lab 17 transfer |
| Shop: totals multiply after a join | Subscriptions: usage and payments share an account | State the grain before aggregating; available lab 11 transfer |
| Shop: missing orders disappear | Clubs: only inactive memberships exist | Preserve the required population; available lab 10 transfer |
| Accounts: any paid order versus newest address | Workspaces: no successful events | Choose result shape and correlate absence; available lab 12 transfer |
| Charges: ties and previous values | Meters: repeated readings and a reset | State ordering and meaning before calculating; available lab 13 transfer |
| Sales: monthly net and weighted average | Subscriptions: usage per active account | Define period, eligibility and denominator; available lab 14 transfer |
| Import: a repeated source event | Import: a new event with identical amounts | Compare event identity and payload, then reconcile; available lab 15 requirement changes |
| Shop: find a customer's orders | Deliveries: find a route's undelivered packages | Preserve exact results while comparing plan work; available lab 18 transfer |
| Shop: five latest orders for one customer | Projects: three latest tickets | Match filtering and ordering, then weigh index costs; available lab 19 transfer |
| Workspace: ascending event pages | Channel: descending messages with ties | Preserve the complete cursor and reverse the comparison correctly; available lab 20 transfer |
| Tasks: forty open become twenty thousand | Mail: twenty queued become one thousand | Inspect estimates separately from actual rows and refresh statistics; available lab 21 transfer |
| Customers: paid orders including empty collections | Projects: open-task counts including zero | Reduce per-parent calls without losing empty results; available lab 22 transfer |
| Support: read subjects and edit selected fields | Dispatch: read tracking/status and update status only | Separate schema, column and write privileges; available lab 23 transfer |
| Documents: restrict an owner's rows | Messages: restrict the recipient's rows | Compare existing-row selection with proposed-row checks; available lab 24 transfer |
| Team: members have different workspace rights | Clinic: staff have read/edit rights by branch | Protect membership facts and test same/cross-tenant operations; available lab 25 transfer |
| Private status lookup | Delivery status lookup | Restrict function execution, owner privileges and name resolution; available lab 26 transfer |
| Product name repeated across packs | Book title shared by editions | Identify the dependency and test whether a proposed key admits legitimate editions. Lab 27. |
| North and South reuse local codes | Cinema screens and showings | Decide which dimensions a lookup needs when the offer changes. Lab 28. |
| Stores reprice tea after an order | Training centres change workshop fees | Preserve the accepted fee and prove that only one listing changes. Lab 29. |
| An editor submits a stale price | Two centres share a workshop code | Choose the row identity and expected revision. Lab 30. |
| Workers move stock in opposite directions | A workshop needs a room and a projector | Acquire both resources in order and inspect a partial attempt after failure. Lab 31. |
| North loses an order response | A booking confirmation disappears before a fee increase | Recover the original receipt while allowing an intentional second booking. Lab 32. |
| A signed-in assistant sees no store | Two library members enter different branches | Separate account, display profile and admission. Draft lab 33; live verification pending. |
| A read-only member owns a draft | A clinic branch grants that member booking-draft edits | Change permission without removing ownership or branch boundaries. Draft lab 34; live verification pending. |
| Placement permission changes after acceptance | A repriced workshop booking needs its original confirmation | Recover the caller's receipt without admitting another booking. Draft lab 35; live verification pending. |
| An account exists but its profile is absent | A student has no display profile or SQL101 enrolment | [Repair only the missing display](labs/36-onboarding-repair/README.md#independent-transfer); enrolment remains absent. |
| A former member returns | A museum guest has an old confidential-file grant | [Create a fresh episode](labs/37-membership-invitations/README.md#independent-transfer); retained old grants stay ineffective. |
| One session signs out or one membership ends | A contractor works in two projects | [Remove one project](labs/38-sessions-and-access/README.md#independent-transfer); distinguish sessions, current admission and retained work. |
| Two checkouts write one current default | Tickets can acquire a second contact | [Transfer 39](labs/39-synchronized-representations/README.md#independent-transfer) |
| A copy reports a finished cursor | A delayed sensor threshold conflicts with a current edit | [Transfer 40](labs/40-migration-reconciliation/README.md#independent-transfer) |
| The old column is still present | A subscription acquires another invoice recipient | [Transfer 41](labs/41-retiring-old-contracts/README.md#independent-transfer) |
| A dump finishes after payment | A booking commits after the snapshot | [Transfer 42](labs/42-recovery-point/README.md#independent-transfer) |
| An order count agrees | A booking retains its accepted fee | [Transfer 43](labs/43-verifying-a-restore/README.md#independent-transfer) |
| A customer presents a paid receipt | A capture names a different booking | [Transfer 44](labs/44-recovering-a-paid-order/README.md#independent-transfer) |

Every planned route needs a worked example, a changed-setting task with feedback, and a later retrieval prompt. The table is the authoring contract for future lessons, not a claim those SQL labs already exist.

## Which system are we discussing?

| Available lesson | General SQL idea | PostgreSQL focus | Supabase focus |
|---|---|---|---|
| Reading the examples | Rows, columns and basic statements | Qualified names and runnable lab syntax | None; optional setup only |
| Stored values | Missing information, defaults, predicates and row rules | NULL comparisons, casts and constraint behaviour | None |
| Selecting rows | Filtering, ordering, paging and selected writes | ILIKE, RETURNING and tested pagination behaviour | None |
| Row identity | Keys, cardinality and scoped uniqueness | Identity, UUID defaults and NULLS NOT DISTINCT | None |
| Joins | Matching pairs, preserved sides and role aliases | Executed INNER/LEFT/RIGHT/FULL/CROSS examples | None |
| Aggregate grain | Groups, duplicate contribution and missing totals | FILTER and tested aggregation behaviour | None |
| Query shapes | Scalar/existence/set contracts and named steps | Error categories and CTE execution examples | None |
| Windows | Ranking, ordering, frames and previous rows | DISTINCT ON comparison | None |
| Reusable reports | Metric definitions, historical amounts and periods | Views, materialized refresh, NUMERIC and timestamptz | None |
| Data handoff | Raw data, validation, reconciliation and replay policy | COPY CSV, input validation and ON CONFLICT | SQL-equivalent staging only; hosted file workflow untested |
| Foreign keys | Reference existence, nullability | Exact declarations and error outcomes | None |
| Business rules | Existence versus eligibility | PL/pgSQL trigger attachment and exceptions | None |
| Derived values | Input versus stored or copied data | BEFORE trigger assignment | None |
| Deletion | Choosing what happens to related rows | Tested delete actions and constraint interactions | None |
| Deferred checks | Validation timing inside a transaction | DEFERRABLE and SET CONSTRAINTS | Editor request boundaries only |
| Transaction boundaries | Atomic groups versus network outcomes | Trigger rollback and ordinary table counters | Connection/request guidance only |
| Competing claims | Stale decisions, atomic claims and retry boundaries | Read Committed, Repeatable Read, row locks and pg_blocking_pids | Requires persistent connections; MCP/editor calls alone do not prove concurrency |
| Compatible change | Existing data, future defaults and old/new callers | Transactional DDL, NOT VALID, validation and lock_timeout | No hosted migration deployment is claimed |
| Query plans | Correct results versus measured work | EXPLAIN ANALYZE, loops, buffers and executed writes | Hosted timings untested |
| Index decisions | Workload benefit versus write/storage cost | Composite, INCLUDE and partial/unique B-tree indexes; WAL observations | Hosted deployment untested |
| Deep pages | Continuation, ties and changing datasets | Tuple comparisons and measured cursor/offset plans | No API paging contract claimed |
| Statistics and maintenance | Estimates versus live facts and cleanup | ANALYZE, VACUUM reports and retained snapshots | Privileged hosted maintenance untested |
| Request work | Query count, response shape and bounded connection reuse | Parameterized pg calls and actual pool checkout wait | Direct Node pool only; Supabase pooling modes remain planned |
| Database roles | Authentication boundary versus allowed operations | session_user/current_user, schema/column/sequence grants and restricted logins | Local administrative role fixtures only |
| Row policies | Existing-row visibility versus proposed-row validity | USING/WITH CHECK, policy composition and privileged exceptions | No hosted policy deployment claimed |
| Tenant membership | Membership and relationship integrity are different rules | Protected policy lookup, composite FK and snapshot revocation limit | JWT/context propagation remains planned |
| Privileged code | Caller, owner and resolved object can differ | Invoker views/functions, definer ownership, FORCE RLS, EXECUTE grants and search_path | No Supabase RPC/Data API verification claimed |
| Product variants | Dependency, candidate keys and reconstructing rows | Compare both directions with EXCEPT ALL | None |
| Store offers | Attribute ownership and scoped offer identity | Generated ID, two unique pairs and an outer join | None |
| Order snapshots | Distinguish current terms from accepted terms | Data-modifying CTE, RETURNING and ON DELETE SET NULL | None |
| Conflicting edits | Compare the version read with the current version | Conditional UPDATE RETURNING and Read Committed recheck | None |
| Lock order | Coordinate access to two resources | Row locks, blocker inspection and 40P01 victim rollback | None |
| Request replay | Identify one purchase across attempts | Unique pair, locking read, atomic receipt and bounded Node transaction retry | None |
| Request identity (draft) | Separate account, profile and admission | Role versus subject; policy predicates and protected membership | Auth, project/user credentials, JWT validation and auth.uid(); live checks pending |
| Authorized requests (draft) | Permission depends on action and resource | Object grants, RLS USING/WITH CHECK and affected rows | Exposed schemas, Data API CRUD and request identity; live checks pending |
| Authorized replay (draft) | Separate accepting a command from reading its result | Actor-scoped unique key, atomic receipt and shared membership lock | POST RPC and structured failure recovery; live checks pending |
| Onboarding repair (draft) | Retry incomplete work at its own boundary | Primary-key idempotence, own-row updates and trigger rollback | Signup/confirmation versus profile repair; live mail/API pending |
| Membership invitations (draft) | Historical acceptance versus current participation | Recipient/store constraints, state transitions and store coordination locks | Subject-bound commands and unchanged-key retries; live API/races pending |
| Sessions and access (draft) | Session, token, membership and history have different lifetimes | Shared read/exclusive removal coordination; retained actor-owned receipt | Two independent logins, explicit logout scopes and expiry; live checks pending |

These labels do not certify cross-database portability. The authenticated-access drafts name Supabase explicitly and build on the earlier PostgreSQL roles/RLS lessons. Their SQL-only checks do not certify the live platform behavior.

## Reader controls

Use [review prompts](REVIEW.md) after a gap. You can open solutions, choose a different branch, or stop midway. A personal record of read / attempted / explained / revisited is optional and is not a mastery certificate.
