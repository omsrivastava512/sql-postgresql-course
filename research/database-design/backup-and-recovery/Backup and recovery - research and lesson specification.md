# Backup and recovery for the shop

**Lesson specification · 3 December 2026 · Planned lessons 42–44.** Lesson 41 ends with Asha able to choose between two addresses. Reinstalling the old checkout would lose that choice. Suppose the shop keeps the new checkout and someone commits a deletion. Which orders can the shop recover, and what evidence would let it resume serving customers? Lesson 43 supplies the planned exercise for objective O15. [Lesson 41](../../../articles/41-retiring-old-contracts.md) · [Topic inventory](../../../TOPIC_INVENTORY.md) · [Companion research log](Backup%20and%20recovery%20-%20research%20log.md)

## The morning of the deletion

The timeline, shop receipt and provider extract below are **fictional**. Times are UTC on the same morning. This small fixture contains two accepted orders before the deletion. It continues lesson 41’s distinction between Asha’s current addresses and an order’s accepted address. [Lab 41](../../../labs/41-retiring-old-contracts/README.md)

| Time | What happened | Where the fact lives |
|---|---|---|
| 08:30 | Order 501 commits for Asha, customer 1, for delivery to `2 Old Wharf`. | Accepted order in the shop database |
| 08:45 | Asha’s move is recorded. Her default is now `30 Cedar Lane`, and her work address is `8 Market Square`. | Current address book in the shop database |
| 09:00 | The morning `pg_dump` takes its snapshot. | Snapshot used for the custom-format archive |
| 09:04 | Order 502 commits for Asha. She chooses delivery to work. | Accepted order in the shop database |
| 09:05 | The provider captures the full charge for 502. The shop sends a receipt that the customer keeps. | Provider record and independent receipt below |
| 09:10 | The dump finishes writing `morning.dump`. | Completed archive stored outside the affected database |
| 10:00 | An accidental deletion of both orders commits. | Damaged shop database |

**Evidence for 502.** Give learners these two records separately. The shop uses one merchant account and one full capture per paid order in this exercise.

| Surviving record | Fields supplied to the learner |
|---|---|
| Customer’s copy of shop receipt `R-502` | Order 502, merchant reference `shop-502`, customer 1, accepted delivery `8 Market Square`, one line of SKU `TEA`, quantity 2 at 1,200 paise each, total 2,400 paise in INR, charge ID `ch_shop_502` |
| Provider’s charge extract | ID `ch_shop_502`, merchant-supplied metadata `order_ref=shop-502`, `captured=true`, `amount_captured=2400`, `currency=inr` |

In the planned exercise these are saved records. A payment record supports the capture amount and currency. The shop needs the receipt to recover the purchased items, buyer and accepted destination. The merchant supplies the order reference as metadata in this fixture. [Stripe Charge object](https://docs.stripe.com/api/charges/object)

## 42 · Which point can we recover to?

**Opening problem.** “The backup finished after order 502 was paid. Will the order be in it?”

**Prerequisite.** Ask the reader to locate a commit and explain which changes a transaction rollback can undo. Revisit the point where the old checkout ceased to represent the address book. [Lesson 06](../../../articles/06-transaction-boundaries.md) · [Lesson 41](../../../articles/41-retiring-old-contracts.md)

**Worked example.** Cover the archive results. Have the reader draw the snapshot, both order commits, capture, dump finish and deletion on one axis. Read the committed order IDs at 09:00. The archive contains 501 alone. The shop accepted 502 while the dump was running. Its later commit cannot enter the snapshot, and its capture took place at the provider. Rolling back a new transaction after 10:00 cannot undo the committed deletion. [PostgreSQL 17 SQL dump](https://www.postgresql.org/docs/17/backup-dump.html) · [Transactions](https://www.postgresql.org/docs/17/tutorial-transactions.html)

Now ask for the database state immediately before the 10:00 commit. Both orders should exist there. PostgreSQL point-in-time recovery (PITR) would need a physical base backup of this cluster completed before the target, plus an unbroken sequence of write-ahead log (WAL) records from the start of that backup through the stopping point. Given the deleting transaction’s identity, recovery can stop just before its commit by excluding that transaction. Replay restores the cluster on its original history up to that boundary. The logical archive cannot serve as the base. The incident supplies only the logical archive and independent business records, so the shop proceeds to lessons 43 and 44. [PostgreSQL 17 continuous archiving](https://www.postgresql.org/docs/17/continuous-archiving.html) · [Recovery targets](https://www.postgresql.org/docs/17/runtime-config-wal.html#RUNTIME-CONFIG-WAL-RECOVERY-TARGET)

**Independent transfer.** On another day the same shop sells workshop places. Booking A commits at 11:58. Booking B starts at 11:59 and commits at 12:01. The dump takes its snapshot at noon and finishes at 12:04. A cancellation error commits at 12:05. Mark what the dump contains. An older physical backup exists, but one required WAL segment before B’s commit is missing. Can the operator promise the state just before the cancellation?

**Observable pass.** The reader places 501 before the snapshot and 502 and its capture between snapshot and finish, then marks the deletion last. They predict exactly `{501}` in the archive and `{501, 502}` immediately before the deletion. To reach that second point, they name the earlier physical base backup, continuous WAL and stopping boundary. For the transfer, they include only A and explain how the missing WAL segment prevents recovery to the requested point. Revisit in 43 by asking which missing order would be *expected* in a correct restore.

**Incident comparison.** GitLab used a roughly six-hour-old disk snapshot after its expected dumps proved unavailable. Ask the reader to identify the interval of later changes at risk in each case. [GitLab’s 2017 postmortem](https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/)

## 43 · How do we know the restore worked?

**Opening problem.** “The restore command finished. Can the shop trust this copy?”

**Prerequisite.** Bring the predicted order IDs from 42. Recall why an order retains its accepted facts after a customer edits a current value. [Lesson 29](../../../articles/29-order-snapshots.md) · [Lesson 41](../../../articles/41-retiring-old-contracts.md)

**Worked example for the pending native drill.** Supply the morning archive and an expected-results card drawn from the timeline. Use PostgreSQL 17 clients, a dedicated disposable instance, and the fixture owner with database-creation permission. Supply the instance’s host, port and role for every command. The source is named `shop_source`. The target is a fresh database named `shop_restore_43`. [PostgreSQL 17 pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html) · [createdb](https://www.postgresql.org/docs/17/app-createdb.html) · [pg_restore examples](https://www.postgresql.org/docs/17/app-pgrestore.html)

1. Inspect the supplied archive with `pg_restore --list morning.dump`. Record the source name, archive format and expected order-table data entry. A table-of-contents entry identifies what to inspect after loading.
2. On the designated disposable instance, create `shop_restore_43` with `createdb -T template0 shop_restore_43`. Stop on a creation error. Connect to the fresh target and record `SELECT current_database(), current_user, inet_server_addr(), inet_server_port()`. Use TCP for this drill. Check all four values against the supplied target connection before restoring. [PostgreSQL 17 session information](https://www.postgresql.org/docs/17/functions-info.html)
3. Using that same endpoint and role, run `pg_restore --single-transaction --dbname=shop_restore_43 morning.dump`. This makes the small restore atomic and stops on an error. Omit `--create`, which would direct the data into the database name recorded in the archive. Reconnect to the target, confirm its identity again, and run the comparisons below. [PostgreSQL 17 pg_restore options](https://www.postgresql.org/docs/17/app-pgrestore.html)

| Check on the restored target | Expected result from the fictional snapshot |
|---|---|
| Read all accepted orders as `(order_id, customer_id, accepted_delivery_address)`. | Exactly one tuple, `(501, 1, '2 Old Wharf')`. A lookup of 502 returns zero rows. |
| Read customer 1’s address book as `(address_key, address_text)`. | Exactly `('default', '30 Cedar Lane')` and `('work', '8 Market Square')`. Neither edit rewrites 501. |
| Run the same checks on a separate prepared copy whose order 501 says `30 Cedar Lane`. | The order count is still one. Reject this copy and report order 501, expected `2 Old Wharf`, observed `30 Cedar Lane`. |

**Independent transfer.** The shop’s Saturday workshop booking W7 locked in a fee of 800 INR. Its current listing reads 850 INR. Supply a fresh workshop archive, the acceptance slip, and two one-booking candidates. Ask the reader to restore the archive into a new disposable target, record its identity, and decide which candidate could match it. One shows 800 on W7 and one shows 850.

**Observable pass.** Collect the target identity, successful restore exit and actual query results. The reader must accept the exact morning tuples, reject the same-count address error, and reject W7 at 850 by citing the accepted fee. At the next session, ask what a zero exit and a count of one still leave unknown.

## 44 · How do we recover a paid order?

**Opening problem.** “The provider shows a charge, but the recovered shop has no order 502. What can we put back?”

**Prerequisite.** Start from the verified 43 state with 501 alone. Lesson 32 supplies the distinction between retrying an intention and looking up an existing result. [Lesson 32](../../../articles/32-request-replay.md)

**Worked example.** Lay receipt `R-502` beside the provider extract. Match both the charge ID and merchant order reference, then check capture status, amount and currency against the receipt. Two packs at 1,200 paise explain the 2,400-paise capture. Use the accepted address on the receipt even if Asha edits her work address tomorrow. The evidence leaves dispatch time unknown.

For this offline, single-operator exercise, check the restored orders and existing payment links first. For a new, complete match, record order 502 with the receipt’s customer, destination, line and total. Link its receipt and captured charge in the same local transaction. Require unique order identity and a unique charge ID in this single-account fixture. If all saved facts and references already agree, report the existing order. If a reference is already bound elsewhere, a saved field disagrees, or a required receipt field is missing, leave the order and payment records as found and record the reason for review. The reconciliation path issues zero provider write requests. [PostgreSQL 17 transactions](https://www.postgresql.org/docs/17/tutorial-transactions.html) · [Unique and primary key constraints](https://www.postgresql.org/docs/17/ddl-constraints.html) · [Lesson 32](../../../articles/32-request-replay.md)

Why keep the charge ID? Stripe can retrieve an existing charge by that ID. With Stripe API v1, a retained idempotency key can replay the first result for the same parameters once execution began. Keys become eligible for pruning after at least 24 hours. Reusing a pruned key can initiate a new request. The shop already has evidence of capture and needs to recover a local record. [Retrieve a charge](https://docs.stripe.com/api/charges/retrieve) · [Stripe idempotent requests](https://docs.stripe.com/api/idempotent_requests)

**Independent transfer.** The shop recovers its workshop bookings. On three independent copies, test (a) a slip for W9 and a full capture with matching booking and charge references for 800 INR, presented twice, (b) the same capture with the slip missing, and (c) the slip paired with an 800-INR capture naming W8. Ask which facts can be recorded and what evidence is still needed. Equal amounts occur in all three cases.

**Observable pass.** After two passes on 502, the recovered order IDs are exactly `{501, 502}`. There is one 502 with the receipt’s exact facts, one link to `ch_shop_502`, and 501 still says `2 Old Wharf`. The simulated provider request log contains zero charge requests across both passes. For transfer (a), require one W9 and one charge link after replay. For (b) and (c), require zero new bookings or links, zero charge requests and an unresolved entry identifying the missing slip or conflicting reference. Revisit a week later with only a charge ID and ask which facts the operator still needs from the customer’s receipt.

## Handoff

Implement the articles and independent fixtures in a later phase. The **native PostgreSQL 17 dump-and-restore drill** and **reader trials for all three lessons** are **pending**. The results above are acceptance criteria. The companion log records the source passages, the GitLab incident comparison and the evidence to collect when the exercises run. [Research log](Backup%20and%20recovery%20-%20research%20log.md)
