# Backup and recovery research log

**3 December 2026.** Research for planned lessons 42–44. The [lesson specification](Backup%20and%20recovery%20-%20research%20and%20lesson%20specification.md) holds the fictional shop timeline, the receipt and the provider extract. The expected rows below are predictions for future exercises.

## Starting question

At the end of lesson 41, Asha can save a second address and order 501 still says `2 Old Wharf`. The old checkout can no longer serve all the data the shop accepts. Objective O15 asks a learner to restore a backup into a disposable database and verify the recovered facts. The new batch carries one question across that boundary. When a deletion has already committed, which facts can the operator recover from each surviving source? [Lab 41](../../../labs/41-retiring-old-contracts/README.md) · [O15 in the topic inventory](../../../TOPIC_INVENTORY.md)

## Source register

| Research question | Inspected passage and finding | Consequence for the exercise |
|---|---|---|
| Which commits enter a logical dump? | PostgreSQL 17 describes a consistent snapshot while other transactions can write. The custom format is selected with `-Fc`. [SQL dump, §25.1](https://www.postgresql.org/docs/17/backup-dump.html) · [pg_dump formats](https://www.postgresql.org/docs/17/app-pgdump.html) | In 42, mark the snapshot separately from the completion of the file. |
| What could reach a later point? | A physical base backup and continuous WAL permit recovery of the cluster. A logical dump lacks the physical starting state for WAL replay. With a known transaction ID as the target, `recovery_target_inclusive=off` excludes its commit. [Continuous archiving, §25.3](https://www.postgresql.org/docs/17/continuous-archiving.html) · [Recovery target, §19.5.6](https://www.postgresql.org/docs/17/runtime-config-wal.html#RUNTIME-CONFIG-WAL-RECOVERY-TARGET) | Have the reader name the missing backup, required WAL coverage and stopping point. Keep both orders in their prediction for recovery just before the deletion. |
| How do we control the restore destination? | PostgreSQL documents listing a custom archive, creating an empty database from `template0` and restoring directly to it with `-d`. With `--create`, the archived database name determines where the data goes. For this small restore, `--single-transaction` also stops processing on error. [pg_restore options and examples](https://www.postgresql.org/docs/17/app-pgrestore.html) · [createdb](https://www.postgresql.org/docs/17/app-createdb.html) | In 43 the operator names the new target, records its identity, and then compares its contents with the expected facts. |
| Which facts identify the connected target? | PostgreSQL exposes the database name, effective role, server address and port to a session. The server address and port can be null over a Unix-domain socket. [Session information, §9.27.1](https://www.postgresql.org/docs/17/functions-info.html) | The planned TCP exercise can check all four values before restoring and again when collecting rows. |
| What should survive an address edit? | Lesson 29 preserves facts accepted at purchase. Lesson 41 supplies customer 1’s two current addresses and order 501’s historical destination. [Order snapshots](../../../articles/29-order-snapshots.md) · [Lab 41](../../../labs/41-retiring-old-contracts/README.md) | Give the comparison copy the current default as its historical address. A one-order count then passes even when delivery would go to the wrong place. |
| What supports a local repair that can be repeated? | A PostgreSQL transaction groups writes into one commit. Primary and unique keys enforce row identities. Lesson 32 checks that a repeated reference still describes the original purchase. [Transactions, §3.4](https://www.postgresql.org/docs/17/tutorial-transactions.html) · [Constraints, §5.5](https://www.postgresql.org/docs/17/ddl-constraints.html) · [Request replay](../../../articles/32-request-replay.md) | In 44, compare saved facts and write the supported order and its charge link together. An identical second pass should find the same records. |
| What does the surviving payment reference establish? | Stripe retrieves an existing charge by its unique ID. The charge records capture status, amount captured in minor units, currency and merchant-supplied metadata. A capture can be partial. [Retrieve a charge](https://docs.stripe.com/api/charges/retrieve) · [Charge object](https://docs.stripe.com/api/charges/object) | Compare the charge ID and order reference across records, then check the captured amount and currency. Recover the line and destination from the independent receipt. |
| Could an old payment request be retried safely? | In Stripe API v1, execution under a key saves the first result, including a server error. Reuse with different parameters raises an error while the key is retained. A key may be pruned once it is at least 24 hours old. After pruning, reusing it can initiate fresh work. [Idempotent requests](https://docs.stripe.com/api/idempotent_requests) | Give the learner the existing charge record. Count charge requests even when the local reconstruction appears correct. |

## A real recovery gap

On 31 January 2017, GitLab.com lost data from its primary database. The team found its expected dump destination empty. The backup job had used a PostgreSQL 9.2 client against a 9.6 server and had failed. GitLab recovered from a manually created disk snapshot roughly six hours old and reported losing later database changes, including issues and comments. Lesson 42 uses this case to ask what happened between the last usable copy and the loss. The shop’s custom archive, orders and payments are fictional. [GitLab’s postmortem, “Recovering GitLab.com” and “Data loss impact”](https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/)

## Cross-check of the fictional evidence

| Decision | Expected order facts | Evidence that would contradict the result |
|---|---|---|
| 42, predict the 09:00 archive | Only 501. At 09:04 the shop accepts 502, at 09:05 the provider captures it, and at 09:10 the file finishes. Both orders exist just before the 10:00 deletion. | Including 502 in the archive uses the finish time as the snapshot. |
| 43, inspect the fresh restore | Exactly `(501, 1, '2 Old Wharf')`. The current default is `30 Cedar Lane`. There is no 502 yet. | One order with the current default substituted for the accepted destination must fail. |
| 44, reconcile twice | One 501 and one 502. Receipt `R-502` and charge `ch_shop_502` agree on `shop-502` and 2,400 paise in INR. The receipt supplies `8 Market Square` and two units of `TEA`. Both passes together issue zero charge requests. | A duplicate line, order or payment link, a changed 501, a provider write, or a booking inferred from conflicting or missing evidence fails the exercise. |

## Research checks completed

On 3 December 2026, the three briefs were checked against the event times, order identities, accepted addresses and payment references above. The repository’s link checker resolved 1,505 local links in 122 course Markdown files with the private study directory excluded. All 13 distinct external source pages cited in the two research documents opened.

## Verification still due

| Check | Status | Evidence to collect |
|---|---|---|
| Native PostgreSQL 17 dump and restore | **Pending** | Record server and client versions. Take a custom dump of the disposable shop with 501 committed. Record the snapshot boundary and the later commit of 502 independently of the dump’s finish time. Keep the archive listing, fresh target identity, restore exit and exact result rows. Repeat the comparisons against the same-count wrong-address copy and retain its failure. |
| Offline payment reconciliation exercise | **Pending lesson implementation** | Record the local rows after each pass and the simulated provider request log. For missing and conflicting receipts, retain the unresolved reason and verify zero created orders and charge links. |
| Reader trials for 42, 43 and 44 | **Pending** | Before showing feedback, collect the reader’s timeline and WAL explanation, their restore verdict with the mismatching field, and their decisions on the three workshop payment cases. Record any hint needed separately from the unaided result. |
