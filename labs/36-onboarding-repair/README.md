# Lab 36: repair the missing profile

Read [the lesson](../../articles/36-onboarding-repair.md). Repository-only work needs no running service: `node tests/verify-account-lifecycle-sql.mjs` checks the SQL with synthetic identities, and `node tests/verify-account-lifecycle-client.mjs` checks mocked request behaviour. The commands below are for a later disposable live environment described in the [lifecycle environment guide](../../supabase/account-lifecycle/README.md); their execution remains pending.

## Initial rows and reset

Run commands from the repository root, using the private `.env.account-lifecycle` environment and `.env.account-lifecycle.json` credential manifest:

```powershell
node --env-file=.env.account-lifecycle labs/account-lifecycle-fixture.mjs users
node --env-file=.env.account-lifecycle labs/account-lifecycle-fixture.mjs reset 36
```

The four aliases are Alice, Bob, Reader and Outsider. All normal fixture accounts are administratively confirmed. Only Bob starts with a profile and North membership. Alice has neither. Inspect [setup.sql](setup.sql) and [solution.sql](solution.sql): identify the profile primary key, display-name CHECK, RLS policies and narrow function-owner privileges. Add `--unsolved` to reset if implementing the reference yourself; setup alone does not grant the ordinary caller a repair path.

## Observe and repair

Predict the first two arrays, then execute:

```powershell
node --env-file=.env.account-lifecycle labs/36-onboarding-repair/request.mjs alice inspect
node --env-file=.env.account-lifecycle labs/36-onboarding-repair/request.mjs alice repair
node --env-file=.env.account-lifecycle labs/36-onboarding-repair/request.mjs alice repair
node --env-file=.env.account-lifecycle labs/36-onboarding-repair/request.mjs alice name Alice
node --env-file=.env.account-lifecycle labs/36-onboarding-repair/request.mjs alice repair
```

First inspection: empty profile and store arrays. First repair: Alice's generated actor and NULL display name. Second repair: the same values. The name PATCH returns one own row, and subsequent repair preserves “Alice”. North remains absent. The administrator checks account/profile/membership counts independently; a returned profile alone cannot prove that no other rows changed.

The CLI's `name` action trims text; an empty argument clears the optional name to NULL. The database rejects untrimmed, blank or over-80-character non-NULL names even when another caller bypasses that convenience. An absent own profile yields an empty PATCH result: explicit repair, followed by a name update, is the intended response.

Run `outsider inspect` and `anon repair`. Outsider has no profile; the anonymous repair fails with a permission error. Inspect the helper: no repair call accepts an actor override. Through a normal authenticated request, try an actor-column PATCH and direct profile INSERT. Both must be denied. A PATCH targeting another actor must affect zero rows. The SQL-only checker exercises these policies under restricted roles.

## Change the missing fact

In the administrator connection, substitute Alice's UUID from the private manifest for the placeholder:

```sql
INSERT INTO course_auth36_private.memberships VALUES ('North', '<alice-uuid>', true);
DELETE FROM course_auth36_api.profiles WHERE actor = '<alice-uuid>';
```

Now predict inspection, repair and inspection again. The profile disappears and returns; the store list stays `['North']`. Query the membership before and after to establish that its actor, store and active flag did not change. Use `reset 36` to restore the original fixture instead of deleting accounts.

The SQL checker also injects a controlled profile INSERT failure and checks that the already-existing account remains. Its separate synthetic AFTER-trigger example fails account creation and checks that neither the account nor profile survives. Explain why “AFTER” is not “after commit”. No managed Auth trigger is installed by these exercises.

## Separate signup and confirmation

The `signup` and `confirm` actions use hidden terminal input for a fresh disposable address/password or a captured TokenHash. They never take those secrets as command-line arguments. This path is separate from the four administratively confirmed fixtures:

```powershell
node --env-file=.env.account-lifecycle labs/36-onboarding-repair/request.mjs alice signup
node --env-file=.env.account-lifecycle labs/36-onboarding-repair/request.mjs alice confirm
```

Here `alice` is only the CLI position; signup prompts for a new address and does not overwrite the existing Alice manifest entry. Follow the environment guide's confirmation, expiry, consumed-token and repeated-signup scenarios. A public signup response is not a reliable account-existence report. Reconcile only the specific synthetic address through the administrator connection. No profile or membership is created automatically.

## Independent transfer

A student has a confirmed account and no profile or SQL101 enrolment. First write the minimal repair and predict the course list. Keep the first hint used with the prediction.

Hint 1: distinguish a display row from an enrolment. Hint 2: the primary key belongs to the existing account; course membership requires a separate authorized operation.

Prepare the independent seed:

```powershell
node --env-file=.env.account-lifecycle labs/account-lifecycle-fixture.mjs transfer 36
```

[transfer.sql](transfer.sql) uses UUIDs supplied privately by the fixture helper, not hard-coded accounts. Bob starts with a student profile and SQL101 enrolment; Alice has neither. Apply Alice's repair, name update and repair again. Expected answer: one own profile, unchanged actor/name on repetition, empty course list, and no change to Bob. The `my_stores` operation represents the course list in this changed setting; it still queries separate admissions. Naming the profile “SQL101” grants nothing.

## Return and evidence

Next session, explain the two rollback boundaries. Around a week later, diagnose a valid login with a missing profile. Around a month later, repeat the distinction for subscriber preferences. Save predictions, first assistance and your explanation from an unaided transfer attempt. Automated reference checks do not establish learner mastery. Real Auth/API, captured mail, hosted delivery and reader evidence remain separate pending gates in [verification](../../VERIFICATION.md).
