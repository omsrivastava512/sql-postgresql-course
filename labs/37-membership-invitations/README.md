# Lab 37: accept once, rejoin without old grants

Read [the lesson](../../articles/37-membership-invitations.md) and the [lifecycle environment guide](../../supabase/account-lifecycle/README.md). Live commands are for a later disposable project. For repository-only checks, run `node tests/verify-account-lifecycle-sql.mjs` and `node tests/verify-account-lifecycle-client.mjs`.

## Initial rows and reset

```powershell
node --env-file=.env.account-lifecycle labs/account-lifecycle-fixture.mjs users
node --env-file=.env.account-lifecycle labs/account-lifecycle-fixture.mjs reset 37
```

Bob owns North, Reader owns South, Alice is active only in South, and Outsider has no membership. North's `stock-report` exists without a grant. All four accounts are already confirmed. This fixture does not send invitation email, resolve an unknown address or create an account.

Read [setup.sql](setup.sql): find scoped invitation keys, the partial unique index on active membership, and both composite foreign keys on grants. Read [solution.sql](solution.sql): every mutation takes the store lock before inspecting and changing invitation/membership state. No ordinary caller can directly edit the private tables. `reset 37 --unsolved` installs the schema without reference functions.

## Accept once and replay

Choose a future ISO timestamp and keep it unchanged on equal creation retries. The example's 2099 deadline is for manual practice, not an expiry test:

```powershell
node --env-file=.env.account-lifecycle labs/37-membership-invitations/request.mjs bob create North north-visit-1 alice 2099-01-01T00:00:00Z
node --env-file=.env.account-lifecycle labs/37-membership-invitations/request.mjs bob create North north-visit-1 alice 2099-01-01T00:00:00Z
node --env-file=.env.account-lifecycle labs/37-membership-invitations/request.mjs outsider accept North north-visit-1
node --env-file=.env.account-lifecycle labs/37-membership-invitations/request.mjs alice accept North north-visit-1
node --env-file=.env.account-lifecycle labs/37-membership-invitations/request.mjs alice accept North north-visit-1
node --env-file=.env.account-lifecycle labs/37-membership-invitations/request.mjs alice list
```

The two creates return the same pending invitation. Outsider is denied. Alice's two accepts return the same accepted membership ID, called M1 below; do not assume it is 1. Listing shows only invitations targeted at Alice. The projection separates invitation `state` from `membership_active`.

Try equal creation with a different target or deadline: expect `P0001` with detail `invitation_payload_conflict`. Reader cannot create or cancel a North invitation. An anonymous accept cannot use knowledge of the key as authority. A new future-dated invitation can be cancelled twice; both results remain cancelled, and Alice's acceptance then returns `invitation_cancelled`. Cancelling the accepted key returns `invitation_accepted`.

Create a separate invitation with a short future deadline and wait until it passes before accepting. Expect `invitation_expired`, with no active membership created by it. Reset first if Alice already has North membership. Waiting on a store lock past expiry is a separate native concurrency test; it must observe blocking and use the real time after lock acquisition.

## Give one episode a grant

Alice cannot yet read `stock-report`. In the administrator connection, substitute the observed M1:

```sql
BEGIN;
SELECT store FROM course_auth37_private.stores WHERE store = 'North' FOR UPDATE;
INSERT INTO course_auth37_private.grants VALUES ('North', <M1>, 'stock-report');
COMMIT;
```

```powershell
node --env-file=.env.account-lifecycle labs/37-membership-invitations/request.mjs alice read North stock-report
```

The response now contains North's synthetic report. The administrator must use the same store coordination lock when changing grants alongside requests. Bob's ownership alone is not an ordinary resource-read grant.

## Remove, reinvite, retry the old removal

Use the observed ID in place of `<M1>`:

```powershell
node --env-file=.env.account-lifecycle labs/37-membership-invitations/request.mjs bob remove North <M1>
node --env-file=.env.account-lifecycle labs/37-membership-invitations/request.mjs alice accept North north-visit-1
node --env-file=.env.account-lifecycle labs/37-membership-invitations/request.mjs bob create North north-visit-2 alice 2099-01-01T00:00:00Z
node --env-file=.env.account-lifecycle labs/37-membership-invitations/request.mjs bob remove North <M1>
node --env-file=.env.account-lifecycle labs/37-membership-invitations/request.mjs alice accept North north-visit-2
node --env-file=.env.account-lifecycle labs/37-membership-invitations/request.mjs bob remove North <M1>
node --env-file=.env.account-lifecycle labs/37-membership-invitations/request.mjs alice read North stock-report
```

Predict before executing. Old acceptance returns M1 inactive. The new key survives the retry of M1's removal and creates M2. Retrying M1 again leaves M2 active. Reading the report still denies because M2 has no grant. Inspect M1's preserved first removal time, the old retained grant and Alice's unaffected South membership.

Repair task: someone proposes updating M1 back to active. Explain the violation, then use a new invitation and episode instead. Another proposal removes by `(store, actor)` on every retry. Explain how a delayed old request could then remove M2. Exact episode identity is part of the command, not just a display field.

## Independent transfer

A museum guest returns after an earlier participation ended. Prepare with `node --env-file=.env.account-lifecycle labs/account-lifecycle-fixture.mjs transfer 37`. [transfer.sql](transfer.sql) starts Alice with one active Museum membership and a `confidential-file` grant. Inspect its ID administratively before the exercise.

Without copying the North commands, remove that participation, create and accept a new invitation, then retry the old removal. Predict confidential-file access and inspect both membership rows. Hint 1: grants name an episode. Hint 2: accepting a new invitation does not copy old grants.

Explained answer: a distinct active episode is created, the old grant remains attached to the inactive episode, and resource access denies until an administrator deliberately grants the new episode. The accepted historical result remains understandable. Record your first hint and unaided explanation.

## Return and evidence

Next session, draw cancellation-first and acceptance-first schedules. Around a week later, explain accepted-but-inactive. Around a month later, choose rejoin semantics for an alumni programme. The bounded checker covers single-session SQL, injected rollback and transfer results. Real competing transactions, Auth/API requests and reader evidence remain pending; sequential replay is not proof of concurrent correctness.
