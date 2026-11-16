# Lab 38: distinguish logout from membership removal

Read [the lesson](../../articles/38-sessions-and-access.md) and [environment guide](../../supabase/account-lifecycle/README.md). The live commands below remain pending. Repository-only verification uses the SQL and client checkers, which cannot establish token validation, provider-session deletion or real blocking schedules.

## Initial rows and two sessions

```powershell
node --env-file=.env.account-lifecycle labs/account-lifecycle-fixture.mjs users
node --env-file=.env.account-lifecycle labs/account-lifecycle-fixture.mjs reset 38
node --env-file=.env.account-lifecycle labs/38-sessions-and-access/request.mjs inspect
```

Alice starts active in North and South. Bob owns North; Reader owns South. An actor-owned North receipt at key `accepted-before-removal` contains a synthetic accepted order using lesson 35's result shape. It was seeded for this exercise; this is not a cross-lab order-placement claim.

Read [setup.sql](setup.sql), [solution.sql](solution.sql) and [request.mjs](request.mjs). The helper signs Alice in twice and requires different session IDs for the same actor. It prints aliases, expiry and results, never credentials. The SQL functions check current membership and deliberately do not look up `auth.sessions`. There is no automatic refresh. `reset 38 --unsolved` installs the schema without the reference commands.

## Observe logout separately

With enough lifetime remaining, run:

```powershell
node --env-file=.env.account-lifecycle labs/38-sessions-and-access/request.mjs logout local
node --env-file=.env.account-lifecycle labs/38-sessions-and-access/request.mjs logout global
```

Each command establishes fresh A/B sessions, records reads before logout, performs the explicitly selected logout, and repeats reads with the deliberately retained token copies. The second command is a new experiment; its global scope also affects any older sessions belonging to this disposable Alice account.

Expected under the declared JWT-validation-plus-membership path: local logout removes A's provider session, leaving B; global logout removes both. Unexpired tokens can still pass that path while membership remains active. Confirm provider state with an administrator query restricted to the specific A/B IDs. The full live checker supplies that observation; these CLI read results alone do not prove session removal. Never DELETE managed session rows to manufacture the expected result.

If the gateway rejects revoked-session tokens immediately, identify and record its extra enforcement before interpreting the result. If a token expires during the intended logout observation, repeat with fresh sessions. A separate genuine-expiry test waits beyond the token's original expiry plus recorded verifier leeway. Altering an encoded expiry creates a signature test, not an expired-token test.

## Remove one membership

Reset lesson 38 and inspect again. Note Alice's exact North membership ID. Replace `<north-ID>` below:

```powershell
node --env-file=.env.account-lifecycle labs/38-sessions-and-access/request.mjs remove North <north-ID>
node --env-file=.env.account-lifecycle labs/38-sessions-and-access/request.mjs inspect
node --env-file=.env.account-lifecycle labs/38-sessions-and-access/request.mjs receipt North accepted-before-removal
```

The remove command establishes A/B, reads both stores, signs in the owner separately and removes the exact episode. Both original Alice tokens must now deny North and permit South. The next `inspect` command signs in afresh and must produce the same admission results. Receipt recovery denies North before lookup.

As administrator, query the exact North receipt and compare its JSON with the initial value. The six result fields are `order_id`, `accepted_sku`, `accepted_description`, `quantity`, `unit_price_paise` and `total_paise`; the final total is text. Store, actor and request key remain unchanged. A denied current read is not deletion of accepted history.

Try Bob's ordinary store read without Alice's credentials. Ownership is authority to remove members in this fixture, not an implicit membership grant. Mix Alice, Bob, Outsider and anonymous requests. Valid identity, ownership and admission are different conditions.

## Predict competing transactions

Draw three native schedules before consulting the reference checker:

| First transaction | Waiting transaction | Expected after release |
| --- | --- | --- |
| Alice reads under shared store lock | Bob removes | Read finishes; removal then commits; later reads deny |
| Bob removes, then commits | Alice reads | Waiting read denies |
| Bob removes, then rolls back | Alice reads | Waiting read succeeds |

The checker must keep separate persistent connections and use a third observer to verify the actual blocker. Sequential commands and arbitrary sleeps are insufficient. No database transaction stays open across a provider logout request. Already returned data cannot be withdrawn by later removal.

## Independent transfer

Run `node --env-file=.env.account-lifecycle labs/account-lifecycle-fixture.mjs transfer 38`. [transfer.sql](transfer.sql) supplies Alice as a contractor in ProjectA and ProjectB, owned by Bob and Reader respectively, plus a ProjectA submitted-work record.

Predict both projects for two sessions, remove the ProjectA membership, and predict a fresh login. Use the exported `twoSessions`, `observeStores` and `removeMember` helpers with project names; `observeStores(config, sessions, ['ProjectA', 'ProjectB'])` changes the inspected list without changing identity. The default CLI's North/South inspection is for the worked fixture.

Hint 1: identify the row that changes. Hint 2: authentication does not recreate participation. Explained answer: both old sessions and a new login deny ProjectA, retain ProjectB, and leave submitted work intact. Verify the historical row administratively. SQL-only execution tests the membership part; it does not replace the two-session experiment or your unaided reasoning.

## Return and evidence

Next session, draw account, session, token and membership separately. Around a week later, explain the different logout/removal observations. Around a month later, propose where an immediate session-enforcement check would run and describe its cost. Keep predictions and first assistance from the transfer. Live local, hosted, native concurrency and reader evidence remain separately pending in [verification](../../VERIFICATION.md).
