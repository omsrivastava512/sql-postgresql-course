# Has every current address actually moved?

The copy job reports four customer rows and four default addresses. Asha and Bilal each have exactly one row at revision 1. Somehow Asha's parcel is going to Bilal's house. What could a count of four have missed?

Here you will stop and resume a PostgreSQL backfill and produce a short list of records that would make a read cutover unsafe. Begin with the bridge from the previous lesson operating on new edits. [Synchronized representations](39-synchronized-representations.md)

## What a checkpoint promises

At expansion the highest historical customer ID is 4. The copier locks its progress row, selects up to two customers beyond the last ID through 4, and locks those customer rows in ID order. It copies the current text and revision to each customer's default slot. It advances the cursor in the same transaction. If that transaction rolls back, another worker can start from the same checkpoint. If it committed but its reply was lost, another invocation can do the *next* two customers. Inspect durable progress to learn which happened.

After the first batch Bilal edits his address from 8 River Road to 16 River Road. The bridge takes it to revision 2. A cached tuple from yesterday still says revision 1. An unconditional upsert could change the address back. The copier instead reads Bilal under the customer lock. It inserts a missing target or refreshes an older target. Two identical versions and values are safe to repeat. A newer target than that freshly locked customer, or equal revisions with different text, requires investigation. Blindly choosing the largest revision could promote corrupt data.

A new customer with ID 5 lies outside the original copy range. Their insert still creates a target through the bridge. The same reasoning covers a newly assigned ID in an old gap behind the cursor. Keep the bridge running until the write handoff. Learn how waiting writers see updated rows in the transaction and lock lessons. [Read Committed](https://www.postgresql.org/docs/17/transaction-iso.html) · [Lock order](31-lock-order.md)

## What a reader needs

Join the original and replacement default by customer ID. Look for an absent row on either side, a different revision, or text for which `IS DISTINCT FROM` is true. This predicate treats two NULL values as equal. Comparing with `<>` alone could miss a move from NULL to a street address. Inspect extra named slots too, since the old checkout can represent only one address per customer during this phase.

In the lab, exchange two street names without changing either ID, revision, or row count. Predict the two IDs the comparison returns. Now try a second default for a single customer. A composite primary key prevents that duplicate in the destination. If a proposed import contains duplicates, group it by the *destination* identity before loading it. Two customers who share one street address are valid.

GitLab's background migration guidance requires retryable jobs and separates finishing jobs from depending on migrated data. Here you can observe the distinction directly. A finished cursor survives a later faulty edit. Comparing the current representations catches it before readers switch. [GitLab's background migration guidance](https://docs.gitlab.com/development/database/batched_background_migrations/)

Run the repair, then apply the rule to sensor thresholds with a delayed revision-3 update. On returning to the lesson, explain why a successful second invocation can return zero rows and still leave a discrepancy worth reporting. [Lab 40](../labs/40-migration-reconciliation/README.md) · [Next lesson](41-retiring-old-contracts.md)
