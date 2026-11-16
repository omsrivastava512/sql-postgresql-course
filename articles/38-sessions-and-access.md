# Alice signed out. Has North access ended?

Alice has two signed-in sessions, A and B, and active membership in North and South. She signs out of A. Bob instead has a different button: remove Alice from North. Both sound like “end access”, but they change different records and can produce different next requests.

The **general SQL idea** is to identify which current fact authorizes an operation. The **PostgreSQL behaviour** is a coordinated membership check without deleting history. The **Supabase integration** distinguishes provider sessions, token expiry and application membership. Requires [request identity](33-request-identity.md), [receipt recovery](35-authorized-replay.md) and [membership episodes](37-membership-invitations.md). Use the [independent lab](../labs/38-sessions-and-access/README.md).

## Two logins, one person

The caller performs two password logins. Both identify Alice, but their `session_id` values must differ. The helper keeps the returned credentials in separate in-memory objects and implements no automatic refresh. Decoding a session ID or expiry is diagnostic inspection; the trusted API path still validates each token. Supabase documents the session claim and its relationship to `auth.sessions`. [Session guide](https://supabase.com/docs/guides/auth/sessions)

Our application tables contain Alice's active North and South memberships. A separate North receipt stores an already accepted order result. Bob owns North; Reader owns South. Owner status lets them remove membership, but does not itself authorize our ordinary store-read operation.

Before any change, A and B both read North and South. Write four predictions before proceeding, then change exactly one boundary.

## Logout changes provider state

The exercise sends an explicit scope: `local` for A only, or `global` for Alice's sessions. A successful provider response is followed by scoped administrator inspection of A and B's session IDs. A local Boolean called `loggedOut` cannot establish what happened at the provider.

Supabase documents that access tokens issued for revoked sessions can remain valid until their expiry. Our declared Data API path validates the token and checks current membership; its SQL functions perform no additional live `auth.sessions` lookup. Under that configuration, a retained unexpired A token can still read North after local logout. B remains a separate session. Global logout affects both provider sessions, but token lifetime must still be considered separately. [Sign-out contract](https://supabase.com/docs/guides/auth/signout)

Retaining a token is deliberate observation code in this lab. It does not instruct an ordinary application to keep using credentials after sign-out. It lets us test the boundary instead of assuming that clearing local memory proves server-side rejection. If a deployed gateway enforces an additional session check, record that configuration and the resulting difference; do not silently call it the same experiment.

Run the logout observation while the tokens still have useful lifetime. Later, wait beyond the original expiry plus the runtime's recorded verifier leeway and retry the unchanged token. That separate rejection is an expiry observation. If expiry happened during the logout experiment, repeat with fresh sessions rather than crediting logout for it.

## Removal changes application authority

Reset the fixture, establish fresh A and B, and have Bob remove Alice's exact North membership. Predict the next requests:

| Request | North | South |
| --- | --- | --- |
| Existing A token | Denied | Allowed |
| Existing B token | Denied | Allowed |
| Fresh Alice login | Denied | Allowed |

Every request can still identify Alice. North is denied because its current membership is inactive. Neither a new session nor a password login inserts an application membership.

The SQL command locks North's store row `FOR UPDATE`, then marks the identified membership inactive. A read locks the same store `FOR SHARE` and checks active membership afterward. Both functions are VOLATILE and are called through POST RPCs. The subsequent check belongs after lock acquisition, so a waiter observes the relevant committed removal. [Read Committed](https://www.postgresql.org/docs/17/transaction-iso.html), [row locking](https://www.postgresql.org/docs/17/explicit-locking.html)

There are limits. A read admitted before removal can finish; removal waits for that transaction to end. A read waiting behind committed removal must deny. If removal rolls back, the waiting read may proceed. Already returned data cannot be recalled. Privileged writers that bypass the coordination protocol are outside its guarantee.

## Keep history and current permission separate

`read_own_receipt` applies the current store-admission rule before looking up the actor-owned receipt. After North removal, Alice cannot recover that receipt through the command. Administrator inspection must nevertheless find the exact original JSON under the original store, actor and request key. The decision to deny today's read is not an instruction to erase yesterday's accepted transaction.

This is the same distinction developed in lesson 35. Lesson 38 is an independent fixture, not a migration of its tables. It also does not implement password recovery, refresh-token rotation, MFA or an account-deletion workflow.

## Mix callers before trusting the result

Miki Pokryvailo's July 2022 Nile engineering account describes stale thread-local identity during tests. That firsthand experience motivates alternating callers and overlapping sessions in our checker, rather than repeatedly testing only Alice. Our API uses a different identity path; the account is not evidence of a PostgREST defect. Ask whether each result belongs to the current request's subject and authority. [Original account](https://www.thenile.dev/blog/multi-tenant-rls)

## Transfer and return

A contractor works on ProjectA and ProjectB. In the [transfer](../labs/38-sessions-and-access/README.md#independent-transfer), remove ProjectA participation while preserving ProjectB and the submitted-work record. Predict old-token requests and a fresh login before trying them.

Next session, draw account, session, token and membership as separate facts. Around a week later, explain why logout and store removal need different evidence. Around a month later, decide where an application needing immediate session invalidation would add its check and what new dependency that creates. Publication remains gated on real Auth/API, concurrent-session and reader evidence; the [verification record](../VERIFICATION.md) separates those from repository-only tests.
