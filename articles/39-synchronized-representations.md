# Which copy of Asha’s address can the shop change?

Asha moves from 14 Cedar Lane to 22 Cedar Lane. The old checkout reads one field on her customer row. A new checkout will eventually offer an address book with a row for each saved address. Both versions are taking orders this afternoon. Which value should the next checkout see if the update succeeds?

In this PostgreSQL exercise, follow one edit from the caller through both tables. Predict what either checkout can read if the address book refuses the edit.

## One writer during overlap

Lesson 17 added a reminder field that old callers could omit. Here the value already has a home, and older software actively edits it. During expansion the old field remains authoritative. Both versions submit an edit to that field with the revision they last read. An accepted edit increments the revision. An AFTER trigger copies the new text and revision into the default address for that customer. Every write in this chain belongs to the same transaction. [Compatible change](17-compatible-change.md) · [Trigger transactions](https://www.postgresql.org/docs/17/trigger-definition.html)

| Point in the exercise | Customer 1 | Address book, key (1, default) |
|---|---|---|
| Immediately after expansion | 14 Cedar Lane, revision 1 | Absent |
| Accepted edit from the old checkout | 22 Cedar Lane, revision 2 | 22 Cedar Lane, revision 2 |
| A second caller submits revision 1 | 22 Cedar Lane, revision 2 | 22 Cedar Lane, revision 2 |

Divya also lives at 14 Cedar Lane. Her identity is customer 4. Moving Asha must leave Divya's record alone. Chen has no delivery address. Clearing Chen's default writes a row containing SQL NULL. A missing row, in contrast, can mean the copier has yet to reach that customer. During expansion the new checkout still reads the customer field, so it works even for an untouched customer.

Suppose checkout commits the customer edit first, then inserts the address-book row in a second transaction. A rejected insert leaves the new address only on the customer. Repeat that prediction with a trigger. The rejected insert now aborts the originating edit too. Asha can retry with the same revision after the cause of the failure is fixed. A lost reply is different. Inspect the current state before acting on an uncertain outcome. [Transaction boundaries](06-transaction-boundaries.md) · [Expected revisions](30-conflicting-edits.md)

## What does the bridge cost?

Jacqueline Xu describes how Stripe captured new subscription changes while moving existing subscriptions out of customer records. That ordering solves a practical problem here. If copying begins first, a later original-field edit can leave a perfectly plausible, obsolete address in the new table. Application code can perform both writes in one transaction if every writer adopts it. The shop uses a database trigger because the old checkout already writes through its existing function. A coordinated maintenance window would let a smaller shop suspend edits for the whole move. [Stripe's migration account](https://stripe.com/blog/online-migrations)

Pausing the backfill leaves the trigger active. Every foreground edit still touches a second row and may wait for it. Shlomi Noach reports that this cost mattered on GitHub's busy MySQL tables even when copying slowed. Here the decision is whether to pause copying and investigate foreground waits. Disabling the bridge would break the promise to the new reader. The shop fixture measures the stored effects of one PostgreSQL edit. [GitHub's engineering account](https://github.blog/news-insights/company-news/gh-ost-github-s-online-migration-tool-for-mysql/)

Work the old and new checkout calls, then introduce a target constraint that rejects one move. In the independent exercise, design the same handoff for a helpdesk's primary contact. At your next session, explain how every new edit can be safe while some original rows are still missing. [Lab 39](../labs/39-synchronized-representations/README.md) · [Next lesson](40-migration-reconciliation.md)
