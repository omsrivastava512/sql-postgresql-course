# Who accepted this invitation, and what happens on rejoin?

Bob invites Alice to North. Alice accepts, leaves, and later receives another invitation. An old confidential-file grant still names her earlier membership. Should that grant silently become useful again? Our fictional policy says no: returning creates a new participation, and new participation needs new grants.

The **general SQL idea** is to give historical results and current authority separate lifetimes. The **PostgreSQL behaviour** is scoped uniqueness, atomic transitions and cooperating row locks. The **Supabase integration** binds acceptance to the authenticated account. Requires [request replay](32-request-replay.md), [request identity](33-request-identity.md) and [profile repair](36-onboarding-repair.md). The [lab](../labs/37-membership-invitations/README.md) is independently resettable.

## Know which account is invited

Bob owns North; Reader owns South. Alice has South membership but none in North. Outsider is a valid, separate account. North contains a `stock-report` resource, initially granted to nobody.

Maria Paktiti's November 2024 WorkOS guide distinguishes invitation paths for existing users and new registrants. It motivates an account-matching question: who is eligible to accept? This is a vendor product explanation, not an incident report. Our smaller exercise uses a known Auth UUID and no email delivery or registration flow. Knowing an invitation key cannot substitute for authenticating as its stored recipient. [Original guide](https://workos.com/blog/model-your-b2b-saas-with-organizations)

Bob creates key `north-visit-1` for Alice with an explicit future deadline. The invitation records store, key, target, creator, deadline and state. `(store, request_key)` is unique. An equal retry returns that record. Reusing the key with another target or deadline returns `invitation_payload_conflict`; it cannot redirect an already issued invitation.

## Acceptance records one episode

Predict these requests before the [worked run](../labs/37-membership-invitations/README.md#accept-once-and-replay):

| Caller and action | Expected result |
| --- | --- |
| Outsider accepts Alice's key | Denied; no membership |
| Alice accepts a pending, unexpired key | One active membership, M1 |
| Alice repeats the accepted key | Same M1; no second membership |
| Bob cancels an accepted key | Conflict; explicit removal is required |

Inside one transaction, acceptance inserts a membership and stores its ID on the invitation. A failure between those writes must roll back both. A partial active membership with a pending invitation would contradict the operation. Composite foreign keys ensure that an accepted ID belongs to the same store and target; a partial unique index permits at most one active membership for an account/store. [Constraint rules](https://www.postgresql.org/docs/17/ddl-constraints.html)

The return object includes both `state` and `membership_active`. Immediately after acceptance they say `accepted` and `true`. Those are separate facts, not redundant fields. Acceptance alone also grants no resource: `read_resource` requires a grant naming the exact active membership ID. Even Bob's owner status is not an implicit resource-read grant in this fixture.

## Choose one coordination point

Invitation creation, acceptance, cancellation and membership removal first lock the store row `FOR UPDATE`. Resource reads use `FOR SHARE`, then check current membership and grants in later statements. At Read Committed, every cooperating command follows the same order: store first, then invitation or membership. This simple protocol serializes writes within one store. It is a teaching trade-off, not a throughput claim. [Row locking](https://www.postgresql.org/docs/17/explicit-locking.html)

Two accepts of one key cannot both create a committed membership. If the first commits, the waiter returns its result. If the first rolls back, the waiter can create the sole committed membership. A sequence gap is acceptable; two active rows are not.

Cancellation racing acceptance has two honest outcomes. Cancellation commits first: acceptance fails. Acceptance commits first: cancellation conflicts. The checker must demonstrate the actual blocked connection before releasing the first transaction; a timed sleep alone proves neither ordering.

Expiry is checked after the store lock is acquired with `clock_timestamp()`. A request that began before the deadline can wait until after it. Using transaction-start `now()` would ask the wrong time question. Once accepted, replay does not apply expiry again: it retrieves the historical result. [PostgreSQL clocks](https://www.postgresql.org/docs/17/functions-datetime.html)

## Old removal must not remove a new arrival

Grant M1 access to the stock report, then remove M1. Its first removal time is preserved, and pending invitations for that account/store are cancelled. The old grant remains as history but is ineffective. Repeating the accepted invitation returns M1 with `membership_active: false`.

Bob now creates a new key. Alice accepts and receives M2. M2 has no copied grants. Retrying removal of **M1** must not remove M2 or cancel an invitation created after M1's removal. That is why removal names an exact membership ID rather than merely “Alice at North”. This is also why the already-inactive branch performs no additional invitation cancellation.

An alternative product might intentionally restore prior roles on reactivation. We chose fresh episodes for this exercise; it is a policy, not a universal definition of rejoining. Lesson 35's actor-owned receipts deliberately survive across membership episodes. Do not migrate those receipts to episode ownership just because this lesson's grants use it.

## Transfer and return

The [independent transfer](../labs/37-membership-invitations/README.md#independent-transfer) changes North to a museum workspace. A returning guest should regain participation without automatically recovering an old confidential-file grant. Keep the old record and explain both its historical meaning and present ineffectiveness.

Next session, predict the two cancellation/acceptance orderings. Around a week later, explain why an accepted invitation can correctly report inactive membership. Around a month later, decide whether an alumni programme should restore past privileges or start a fresh episode, and state the required rule explicitly. Continue to [sessions and access](38-sessions-and-access.md) to separate leaving a store from signing out of a device.
