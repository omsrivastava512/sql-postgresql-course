# Which point can the shop recover to?

By the time the backup finished, Asha had paid for order 502. An hour later the operator discovered that a deletion had committed. Does the archive contain her order? Start with the fictional shop from [lesson 41](41-retiring-old-contracts.md). Yesterday’s checkout could no longer represent both of Asha’s addresses. Today the shop needs to recover accepted orders.

| Time (UTC) | Event |
|---|---|
| 08:30 | Order 501 commits with delivery to `2 Old Wharf`. |
| 08:45 | Asha’s default becomes `30 Cedar Lane`. Her work address is `8 Market Square`. |
| 09:00 | The morning dump takes its snapshot. |
| 09:04 | Order 502 commits with delivery to work. |
| 09:05 | The provider captures its charge. Asha keeps her shop receipt. |
| 09:10 | The archive finishes writing. |
| 10:00 | A deletion of both orders commits. |

Draw a line at the snapshot and write the order IDs visible there. Move the line to just before the deletion. Which answer describes the file on disk?

PostgreSQL’s logical dump reads a consistent snapshot while sales continue. The 09:00 snapshot includes 501. Order 502 enters the database four minutes later, even though the dump process is still working. At 09:10 the file closes over the same snapshot. The provider records its capture independently. [PostgreSQL 17 SQL dump](https://www.postgresql.org/docs/17/backup-dump.html)

## Could we recover both orders before the deletion?

A rollback can discard a transaction still in progress. The deletion has already committed. To recover the cluster just before that commit, an operator would need an earlier physical base backup and continuous write-ahead log (WAL) from the start of that backup through the target. Replay can stop before a known deleting transaction commits. A logical dump cannot serve as the base for WAL replay. This shop has only its logical archive, Asha’s receipt and the provider record. [Transactions](https://www.postgresql.org/docs/17/tutorial-transactions.html) · [Continuous archiving](https://www.postgresql.org/docs/17/continuous-archiving.html) · [Recovery targets](https://www.postgresql.org/docs/17/runtime-config-wal.html)

GitLab faced a real recovery gap in January 2017. Its expected dumps were unavailable. The team recovered from a disk snapshot roughly six hours old and lost later database changes, including issues and comments. What would the time of the *last usable copy* tell an operator that the backup schedule could never tell them? [GitLab’s postmortem](https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/)

Use the event ledger to test your prediction, then try a workshop booking that was in progress when the snapshot was taken. [Lab 42](../labs/42-recovery-point/README.md)
