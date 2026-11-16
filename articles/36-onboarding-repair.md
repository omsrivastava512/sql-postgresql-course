# An account exists. Which setup step should retry?

Alice can sign in, but her welcome screen has no display name. The account was committed yesterday; the application profile was never created. Pressing “sign up” again would repeat the wrong operation. Before writing a retry, name the missing row and the transaction that owns it.

The **general SQL idea** is to repair incomplete work without repeating completed work. The **PostgreSQL behaviour** is primary-key idempotence and transaction rollback. The **Supabase integration** separates provider signup and confirmation from application profile creation. Bring [request identity](33-request-identity.md), [privileged functions](26-privileged-code.md) and [request replay](32-request-replay.md). The [independent lab](../labs/36-onboarding-repair/README.md) supplies its own accounts and tables.

## Start with three facts

Our fictional fixture begins here:

| Person | Confirmed account | Display profile | Active membership |
| --- | --- | --- | --- |
| Alice | Present | Absent | None |
| Bob | Present | Name: Bob | North |
| Outsider | Present | Absent | None |

The profile has one row per account: `actor` is its primary key and references the Auth account; `display_name` is optional. Membership is a different table. A profile called “Administrator” remains display information. It cannot admit its owner to North.

Predict Alice's first inspection. Authentication succeeds. Her profile query returns an empty array, and `my_stores()` returns an empty array. Those identical-looking responses describe two missing facts. We will repair only the profile.

## Insert once, preserve later edits

The command derives Alice's UUID from the validated request context. It accepts no actor parameter. Its core is:

```sql
INSERT INTO course_auth36_api.profiles (actor, display_name)
VALUES (caller, NULL)
ON CONFLICT (actor) DO NOTHING;
```

The function then selects the caller's row in a separate statement and returns `{actor, display_name}`. The primary key prevents a second profile. `DO NOTHING` also matters: repair must not replace a name Alice supplied after the first attempt. Under this fixture's Read Committed operation, the later SELECT obtains its own statement snapshot; the full function is in [solution.sql](../labs/36-onboarding-repair/solution.sql). [PostgreSQL INSERT](https://www.postgresql.org/docs/17/sql-insert.html)

Run repair twice. Both results identify Alice and initially contain a NULL name. Use the separate profile PATCH to save “Alice”. Repair a third time: the result still says “Alice”. None of these calls changes the account or membership tables. The repeat result is evidence of the command's effect, not proof that a signup request is safe to replay.

The permission path is equally specific. Ordinary callers can read their own profile and update only its name. They cannot INSERT profiles directly, change `actor`, delete profiles or edit memberships. The narrowly owned repair function has the required INSERT privilege and its own RLS policy. A SECURITY DEFINER label alone does not grant its owner every privilege or bypass row policies.

## A failure before commit is different

Compare these two schedules before running the SQL checker:

| Schedule | Failure | State afterward |
| --- | --- | --- |
| Account commits; later profile repair starts | Profile INSERT fails | Account remains; missing profile can be repaired |
| Account INSERT fires a synchronous profile trigger | Trigger fails | Account INSERT and trigger effects roll back together |

An AFTER trigger runs after the row event, not after the transaction has committed. PostgreSQL keeps the trigger's effects inside the triggering transaction. Our negative control uses synthetic account/profile tables; it does not install a trigger on managed Auth tables. [Trigger transaction rules](https://www.postgresql.org/docs/17/trigger-definition.html)

Supabase's user-data guide presents profile creation with a trigger and warns that trigger failure can block signup. That is official behaviour guidance, not a reported production incident. Here we choose explicit post-login repair so an optional display failure can be retried independently. The trade-off is that readers must tolerate an absent profile. A synchronous trigger would support a different invariant: account creation and profile creation succeed together. [User-data guide](https://supabase.com/docs/guides/auth/managing-user-data)

## Repair does not grant admission

Now give Alice legitimate North membership administratively, delete her profile, and repeat the repair. Predict North before deletion, after deletion and after repair: it remains available in all three states. The membership row is unchanged. The opposite experiment starts with no membership: profile repair leaves the store list empty.

An attempt to edit Bob's profile must affect zero rows; an attempt to change Alice's actor column is denied. A name containing only spaces is rejected by the database rule. The caller trims input and may send NULL to clear an optional name. These rules preserve display data; they do not implement account recovery or concurrent edit conflict detection.

## Confirmation belongs to the provider

The normal fixture accounts are administratively confirmed. That shortcut establishes neither signup nor mail delivery. The separate future lifecycle exercise signs up a fresh disposable address with confirmation enabled, privately obtains a provider-issued confirmation token, verifies it and then signs in. It also tries expired and consumed tokens. Do not manufacture a token or alter an Auth row and call that confirmation evidence. [Email template variables](https://supabase.com/docs/guides/auth/auth-email-templates)

A captured message, successful verification and delivery to a person's hosted mailbox are separate observations. The current repository-only checks exercise SQL and mocked client responses; the live observations remain pending.

## Transfer and return

A student has an account but no display profile and no SQL101 enrolment. In the [transfer exercise](../labs/36-onboarding-repair/README.md#independent-transfer), repair the display, preserve later name edits, and explain the empty course list. Do not solve enrolment by inserting another account or changing a profile name.

Next session, draw the two transaction boundaries from memory. Around a week later, explain why another signup is the wrong profile repair. Around a month later, apply the same distinction to a paid subscriber missing a preferences row. Continue to [membership invitations](37-membership-invitations.md), where the missing fact really is application authority and an authorized owner must create it.
