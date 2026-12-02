# When can the shop retire its old address field?

Asha now has a home address and a work address. An operator sees the old delivery-address column still on the customer row and proposes reinstalling yesterday's checkout. Before agreeing, read the migration phase. When did the shop last promise to keep that column current?

In this PostgreSQL lab you will switch the readers, switch the writers, rehearse fallback, then commit to the address book. Each decision leaves different evidence. Start with the fresh comparison from lesson 40 and keep order 501's accepted delivery address, 2 Old Wharf, in view. That order already has its own history. [Reconciliation](40-migration-reconciliation.md) · [Order snapshots](29-order-snapshots.md)

| Phase reached | What happens on Asha's next edit | What the operator can still do |
|---|---|---|
| expanded | Both clients edit the customer. The trigger copies the edit. | Serve original-field reads while copying finishes. |
| new_reads | New checkout reads the target. Both writers still use the customer. | Return new readers to the customer field. |
| new_writes | Old calls are rejected. New checkout edits the target and mirrors the customer in one transaction. | Compare again, reinstate the trigger, then admit old callers. |
| address_book | New checkout may add work and edit home. The former address text freezes. | Repair the address-book application going forward. |
| retired | The original address field has been dropped. | Continue from saved addresses and their revisions. |

## Who can enter while the switch runs?

Every supported read and write takes a shared lock on the single phase row before accessing customer data. A transition takes an exclusive row lock first. Earlier calls finish under the old contract. Later calls inspect the phase after that lock is released. Inside the gate, a fresh Read Committed statement checks the data and the expected phase epoch. The lab compares four customers while holding this lock. Applying the same full scan to a large production table would hold callers up for the duration of the comparison.

The step records its request ID, expected epoch and destination phase in the transaction that changes the schema. Suppose step R switches reads, step W subsequently switches writes, and R's reply never reached the operator. Repeating R with its original payload returns R's recorded outcome **and the current phase**. It cannot switch the database back to the read step. Reusing R for another instruction is an error. [Request replay](32-request-replay.md)

## What ends fallback?

Switching writes early in a rollout can strand an old worker with a perfectly valid database connection. Drain old application processes, scheduled jobs and queued retries before closing their route. A gate can reject the next old call. A successful comparison cannot tell you whether a delayed worker will try to make it. Stripe describes locating legacy read and write paths during its change to subscriptions. GitLab's column-removal procedure also accounts for schema caches and dependent views. [Stripe's account](https://stripe.com/blog/online-migrations) · [GitLab on removing columns](https://docs.gitlab.com/development/database/avoiding_downtime_in_migrations/)

When the shop opens the address book, it accepts states the old checkout cannot serve. Home can move again while the old column still shows yesterday's address. Work has no slot there at all. This is the end of the promised application fallback. Dropping the column later has a separate gate. A dependent report can block that DDL. A failed transaction rolls its changes back. Find the report's owner and migrate its query before retrying.

If a defect appears after the address book opens, a forward repair can preserve both addresses. Restoring a backup would put the database at an earlier point in time and require accounting for subsequent orders and external effects. Restoration needs its own verified procedure. Reinstating the old column definition alone supplies none of its former values.

Predict the last safe fallback in the invoice-recipient exercise. Return a month later with just the phase table and name the data evidence and the deployment evidence you would need for the next switch. [Lab 41](../labs/41-retiring-old-contracts/README.md)
