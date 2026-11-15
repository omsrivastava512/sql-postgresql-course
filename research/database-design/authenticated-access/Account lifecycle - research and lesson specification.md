# Account lifecycle: research and lesson specification

15 November 2026, Asia/Kolkata. Research and implementation handoff for proposed lessons 36–38. These lessons are not implemented by this document. Read the [research log and verification matrix](Account%20lifecycle%20-%20research%20log.md) for sources, executed probes and pending evidence.

## The question after authenticated access

Lessons 33–35 begin with useful facts already in place: an account, an application identity and a store membership. They then ask whether that person may change a row or recover an accepted receipt. The next branch asks how those facts come into existence, which failure needs repair, and what must remain separate when access ends.

Follow Alice through three moments. Her account exists but her profile does not. Bob invites her into North; accepting the invitation creates one participation in that store. Later Alice signs out of one session, or Bob removes her North membership. Neither event should be explained as deleting Alice's accepted orders. A new sign-in must not reconstruct a removed membership.

These are three lessons because their transaction boundaries differ. Profile repair operates on an application row after authentication. Invitation acceptance changes application authority. Session termination is a provider operation whose effects must be distinguished from application authorization. Combining them into one signup function would hide the failures we want a reader to explain.

The audience is programmers learning SQL/PostgreSQL. The prerequisite route is lessons 23–26 and 33–35, with transactions, conditional writes and retries from 16 and 30–32. The course can advance independently of the author's personal study pace. Article length follows the explanation, with one worked journey and one independent transfer per lesson.

## Research findings and selected teaching policies

### Repair the missing fact at its actual boundary

Supabase's user-data guide shows a profile trigger and warns that failure can prevent signup. Its troubleshooting guide identifies custom trigger, constraint and permission failures as possible causes of user-creation errors. An AFTER trigger does not mean an after-commit task: PostgreSQL rolls back the triggering statement and its trigger effects together. A separately attempted profile write after a successful account commit is a different failure. [User-data guide](https://supabase.com/docs/guides/auth/managing-user-data), [diagnostic guide](https://supabase.com/kb/troubleshooting/database-error-saving-new-user-RU_EwB), [trigger transaction rules](https://www.postgresql.org/docs/17/trigger-definition.html)

Choose explicit post-sign-in repair for the main fixture. A missing optional display profile must not deny otherwise valid store membership, and creating that profile must not create membership. Use the managed Auth service to create real accounts; never INSERT directly into its tables. A synthetic account table belongs only in the bounded SQL negative control.

The alternative, synchronous trigger creation, can enforce a profile's existence together with the account write, but makes a profile failure a signup failure. Teach that alternative as a small transaction comparison rather than install a permanent trigger on the managed account table. This resolves the ambiguity in the earlier L1 brief: the main repair exercise starts after an account exists; a separate rollback experiment starts before it exists.

### An invitation authorizes one identified recipient

Maria Paktiti's WorkOS guide distinguishes existing-user invitations from registration and describes checking whether the signed-in user is eligible to accept. This is a vendor-authored product explanation, not a production incident. It motivates a wrong-account test. Our implementation uses a previously resolved Auth UUID and no email invitation service; WorkOS's account-matching and domain policies are not inherited. [WorkOS guide, 1 November 2024](https://workos.com/blog/model-your-b2b-saas-with-organizations)

The [existing permission model](../identity-permissions-and-sharing/How%20business%20apps%20model%20identity%20permissions%20and%20sharing.md#invite-bob-then-give-him-useful-access) already establishes the useful distinction between an accepted invitation's historical result and a new membership episode. Adapt that policy, not its trusted caller-supplied actor interface. A real request must derive its actor from validated request context.

Select known-account invitations for lesson 37. The invitation key is an operation identifier, not a bearer credential. Knowing the key is insufficient: the accepting subject must equal the stored target. The caller cannot substitute a UUID or use a changed email address to redirect the invitation. Inviting an unknown email, delivery, address verification and account linking need a later model.

A removed membership stays inactive forever. Rejoining creates a new membership ID with no old grants. Replaying an already accepted invitation returns its old ID and current inactive state; it never restores access. This is our fictional policy. WorkOS separately documents reactivation that preserves roles, illustrating why a product must choose its rejoin semantics explicitly. [WorkOS lifecycle explanation, Maria Paktiti, 3 November 2026](https://workos.com/blog/organization-membership-deactivate-vs-delete)

### A session and a membership are different clocks

Supabase documents local, global and other-session sign-out scopes. It also states that previously issued access tokens can remain valid until expiry after sign-out. Its session guide identifies a session claim and explains an additional session-record check for applications needing that boundary. Do not silently add such a check and then attribute the result to ordinary JWT validation. [Sign-out contract](https://supabase.com/docs/guides/auth/signout), [session guide](https://supabase.com/docs/guides/auth/sessions)

Lesson 38 deliberately uses the existing token-validation-plus-current-membership model, without an additional live session lookup in every SQL request. Under that declared configuration, a retained unexpired token can still authorize a store read after logout if membership remains active. Removing North membership instead makes a fresh North request fail while South remains available. A new login changes neither membership. This counterexample is the lesson's main result, not a defect to mask by clearing all test credentials before observation.

Nile's firsthand account describes request identity leaking through reused thread-local context during testing. That motivates alternating users as well as sessions in our future checker. It does not establish that PostgREST shares Nile's implementation or bug. [Miki Pokryvailo, 26 July 2022](https://www.thenile.dev/blog/multi-tenant-rls)

Refresh-token rotation, concurrent refresh, reuse detection and lost refresh responses are excluded. Session IDs are diagnostic identifiers, not credentials or new membership keys. Avoid any claim that a valid JWT guarantees that the provider still retains its session.

## Three independent lesson briefs

### 36 — An account exists. Which setup step should retry?

Proposed stem: `onboarding-repair`. General idea: separate completed work from incomplete work. PostgreSQL focus: primary-key idempotence, own-row updates and transaction rollback. Supabase focus: account creation/confirmation versus application records.

Initial state: Alice is a confirmed Auth account with no profile and no membership; Bob has a profile and North access. Outsider is a separate confirmed account. Names in prose are aliases; actual account IDs come from the fixture manifest. In a separate lifecycle scenario Alice begins unconfirmed, with no application records.

Worked sequence: Alice signs in, observes no profile, calls `repair_profile()`, and receives one profile with a NULL display name. She repeats the command and receives the same row. She supplies a display name through an own-row PATCH. Another repair preserves that value. North remains inaccessible throughout. The administrator's before/after query establishes that no second account or membership was created.

Predict two failures. A controlled rejected profile write after the account commit leaves the account intact. A failing AFTER trigger in the synthetic signup transaction leaves neither new account nor profile. Explain the rollback boundary before discussing the provider's generic HTTP error. A live signup-trigger experiment, if later authorized in a dedicated local stack, must target only its fixture identity and remove only its own trigger; no broad cleanup of managed-schema triggers is permitted.

Repair task: remove Alice's profile after she has legitimate North membership, then repair it. Membership must survive both deletion and repair. The caller may recreate only their own profile. Supplying an `admin` display name or user metadata does not create permissions.

Independent transfer: a student has a confirmed account and an absent display profile, but no course enrolment. Ask for the minimal repair and the expected course list. Hint 1: identify which row is absent. Hint 2: enrolment needs its own authorized operation. Explained answer: insert one own profile, retain the account ID, leave enrolment absent; repeat safely without overwriting later display edits. Reject attempts to repair another student's row.

Return prompts: next session, draw the two commit boundaries; after a week, explain why another signup is the wrong profile repair; after a month, apply the distinction to a paid subscriber missing a preferences row. Evidence targets: A02/A12, with limited A01/A04 and T11/O12 reuse. Do not mark email delivery or a complete onboarding system covered by this exercise.

### 37 — Who accepted this invitation, and what happens on rejoin?

Proposed stem: `membership-invitations`. General idea: explicit admission and record lifetimes. PostgreSQL focus: scoped uniqueness, atomic state transitions and cooperating locks. Supabase focus: authenticated recipient binding.

Independent initial state: Bob owns North, Reader owns South, and Alice is an active South member with no North membership. Outsider has neither. Ownership is fixed fixture configuration, separate from ordinary membership; owner transfer and owner removal are not interfaces in this lesson. North contains the resource `stock-report`; ordinary membership alone does not grant access to it.

Worked sequence: Bob issues North invitation `join-1` to Alice. Outsider's acceptance fails. Alice accepts, obtaining episode M1. Repetition returns M1 and creates no additional membership. The administrator adds a `stock-report` grant to M1 as a supplied fixture step. Alice can now read that resource. Bob removes M1; its grant remains historical but ineffective, and pending invitations for Alice/North are cancelled. Her South membership remains active. Replaying `join-1` returns inactive M1. A new `join-2` produces M2 without M1's grant. Administrator assignment to M2 would be a new authority decision.

Show a small initial/after table for invitation state, membership ID/activity and effective resource access at every step. Learners must inspect the historical row as well as the fresh permission result. Compare with lesson 35: accepted receipts belong to the stable actor/store/key, while these grants belong to one membership episode. Rejoining does not rewrite an accepted order or automatically copy a grant.

Repair task: diagnose a naive acceptance path that treats any known key as sufficient, then one that reactivates an old membership on accepted replay. Explain the missing subject check and lifetime distinction; retain original rows when repairing the design.

Independent transfer: a former project guest is reinvited. They may join the project but must not recover their old confidential-file grant. Hint 1: distinguish account and participation IDs. Hint 2: point the grant at the old participation. Explained answer: a fresh membership, the old grant retained but ineffective, old invitation replay showing the old result, and a separate grant if the new participation should regain access.

Return prompts: next session, explain a key's two possible meanings; after a week, predict acceptance racing cancellation in both orders; after a month, explain why retrying an old removal must not remove a new episode. Evidence targets: A10/A13, T11/T12, R03–R05 and O12; email invitations remain introductory only.

### 38 — Still signed in. Still allowed?

Proposed stem: `sessions-and-access`. General idea: distinguish identity proof from current authority and historical facts. PostgreSQL focus: fresh-request visibility and coordinated membership checks. Supabase focus: expiry and explicit logout scope.

Independent initial state: Alice has active memberships in North and South, two separately established sessions A and B, and one immutable North receipt seeded as a prior accepted result. Bob owns North; Reader owns South. The receipt is synthetic fixture history, not evidence that a live order was placed by this lab.

Worked sequence uses fresh reset branches to avoid confounding causes. First log out A with explicit local scope; retain a private pre-logout token copy solely for the test. Observe provider session removal separately from an immediate store read using that still-unexpired token. B remains a different session. Next branch removes Alice/North while both tokens remain valid: North denies, South succeeds, and the receipt row remains. A new login still cannot admit Alice to North. A third branch tests true token expiry without altering signed claims or auto-refreshing them.

Compare global logout in another fresh two-session branch: observe both provider sessions gone and distinguish that fact from unexpired bearer-token behavior. Never infer token invalidation from the caller forgetting its own token. The ordinary caller clears its affected credentials after logout; the observer-held copies exist only for the deliberate negative control and are discarded afterward.

Repair task: replace the claim that every request with role `authenticated` may read North with a current membership check. Explain why UI-only logout and an account-wide deletion are inappropriate substitutes for removing one store membership.

Independent transfer: a contractor has two project memberships and two sessions. Remove only Project A. Hint 1: draw separate account, session and membership rows. Hint 2: repeat requests for A and B with the same unexpired credential. Explained answer: A denies after removal commits, B remains permitted, logout has its separately selected scope, reauthentication does not restore A, and committed work remains stored.

Return prompts: next session, name what each of expiry/logout/removal changes; after a week, distinguish a fresh denied request from one already admitted; after a month, identify what extra enforcement a requirement for immediate session invalidation would need. That stronger session design is a later lesson, not a hidden implementation in this one. Evidence targets: A01/A03/A10/A13 and O12, without claiming refresh or account-recovery coverage.

## Implementation decisions for the later lesson batch

The following contracts are selected teaching policies, not claims about Supabase's built-in membership behavior. They are precise enough to implement after separate authorization for the lesson batch.

### Fixture, storage and privilege boundaries

Use independent pairs `course_auth36_api/private`, `course_auth37_api/private`, `course_auth38_api/private`. Reuse the four manifest aliases; real Auth IDs are supplied by provisioning, never hard-coded. Each reset verifies manifest/project identity before replacing only its own schemas. No membership or record lookup crosses lesson schemas.

| Fixture | Required records and constraints |
|---|---|
| 36 | API `profiles(actor uuid PRIMARY KEY REFERENCES auth.users(id), display_name text NULL)`; name NULL or trimmed length 1–80. Private `memberships(store text, actor uuid REFERENCES auth.users(id), active boolean NOT NULL)` with pair PK. Profiles and memberships are independent; no profile FK from membership. |
| 37 | Private `stores(store text PRIMARY KEY, owner_actor uuid NOT NULL REFERENCES auth.users(id))`; immutable to learner callers. Private `memberships(id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, store text NOT NULL REFERENCES stores, actor uuid NOT NULL REFERENCES auth.users(id), active boolean NOT NULL, joined_at timestamptz NOT NULL, removed_at timestamptz NULL)`. Unique `(store,actor,id)` plus partial unique `(store,actor) WHERE active`; activity agrees with removed_at nullability. |
| 37 invitations | Private `invitations(store, request_key, target_actor, created_by, created_at, expires_at, state, accepted_membership_id, accepted_at, cancelled_at)`. PK `(store,request_key)`; store/account FKs; all except the three outcome fields NOT NULL. Text key trimmed length 1–100; state pending/accepted/cancelled; expiry later than creation. State CHECK ties outcome fields to its state. Composite FK `(store,target_actor,accepted_membership_id)` references the membership's unique triple. No expiry-in-CHECK rule based on the changing current clock. |
| 37 grants | Private `resources(store,resource_key,body)` with pair PK and store FK; `grants(store,membership_id,resource_key)` with triple PK, composite FKs to `(store,id)` on memberships and resource pair. Add the corresponding membership unique `(store,id)`. Grants target episodes, not account IDs. Only administrator fixture steps assign grants. |
| 38 | Private stores/memberships with the same episode structure, but no invitation/grant subsystem. Private `receipts(store,actor,request_key,receipt jsonb NOT NULL)` with triple PK and store/account FKs. No membership FK or deletion cascade. Seed one receipt with lesson 35's field/money shape. |

For invitations, store/key/state are text; target_actor/created_by are UUID; accepted_membership_id is integer; all time fields are timestamptz. Resource keys/body and receipt keys are text; grant member IDs are integer. Receipt actor is UUID, and all receipt/resource/grant fields are NOT NULL. Pending invitation outcomes are all NULL; accepted requires ID/time and NULL cancelled_at; cancelled requires cancelled_at and NULL accepted fields. FK deletion is NO ACTION. Retain application history until explicit fixture reset. No user/account deletion operation is exposed. Existing lesson 35's membership model remains unchanged: lesson 37 is an independent model for episode-owned grants, not a migration of lesson 35.

Give each fixture a dedicated NOLOGIN, NOSUPERUSER, NOBYPASSRLS function owner, fixed `search_path = pg_catalog, pg_temp` and qualified object names. Follow the existing fixtures' role checks and revocation pattern. Revoke PUBLIC/anon function execution and ordinary private-schema/table access, including ambient default grants. Grant only the referenced private-table columns/actions and required identity sequences. Locking SELECTs need the corresponding UPDATE privilege; a narrow column grant suffices. Revoke schema CREATE after installation. Functions derive `auth.uid()` and reject NULL with 42501. The trusted gateway validates tokens; the helper does not.

36 permits authenticated own-profile SELECT and UPDATE of display_name only, through RLS and column privileges. No ordinary INSERT/DELETE; `repair_profile` owns creation. 37/38 private records have no direct Data API routes; only the API schemas are exposed. Administrator observations are independent from the learner credentials. These controls are a teaching perimeter, not a completed deployment audit.

### Application operation contracts

All command/locking functions below are POST RPC, VOLATILE and SECURITY DEFINER. Request JSON keys use `p_` plus the parameter names in the table. Read-only diagnostic helpers that take no row locks may be STABLE. Successful scalar results are JSON objects; accepted/repeated commands return HTTP 200 through PostgREST. No caller supplies the acting account, accepted membership ID, current time or authority flags as an override.

| Operation | Inputs, authority and result |
|---|---|
| 36 `repair_profile()` | Authenticated subject only. INSERT own actor with NULL name ON CONFLICT DO NOTHING, then SELECT own row in a separate statement at Read Committed. Return `{actor,display_name}`. Never overwrite an existing name, create membership or call Auth signup. |
| 36 profile PATCH | `display_name` only, own row. Caller trims input; the database CHECK also requires name = btrim(name) and rejects non-NULL names outside length 1–80. NULL clears optional display information. An absent row yields zero affected rows and should lead to explicit repair. No claim of concurrent edit conflict detection. |
| 36 `my_stores()` | No arguments; return a sorted JSON array of store strings where the derived actor has active membership. Ordinary snapshot read, with no immediate-revocation guarantee. |
| 37 `create_invitation(store,key,target_actor,expires_at)` | Current fixed store owner only. Target is an existing fixture account UUID; accounts are seeded confirmed, but creation does not query confirmation state. The recipient must authenticate before acceptance. No account-directory search is exposed. Bind original creator, target and exact timestamp to `(store,key)`. New key requires future expiry and no active target membership; return invitation projection. Equal replay returns existing projection even after expiry; changed creator/target/expiry conflicts. |
| 37 `accept_invitation(store,key)` | Derived actor must equal target. Pending unexpired invitation with no active membership creates one episode and records accepted ID/time atomically. Accepted replay returns the same ID and its current activity without applying expiry again. It does not reactivate. |
| 37 `cancel_invitation(store,key)` | Current store owner only. Pending, including expired-pending, becomes cancelled; repeated cancellation returns the same projection. Accepted invitation conflicts; use removal of its membership instead. |
| 37/38 `remove_member(store,membership_id)` | Current fixed store owner only; ID must belong to that store. Mark that episode inactive, preserving its first removal time. Repetition has no new effect. In 37, only the first active-to-inactive transition also cancels all pending invitations for that actor/store. Retrying removal of an already inactive old episode must not cancel a later reinvitation or affect the new episode. Return `{membership_id,active:false,removed_at}`. |
| 37 `my_invitations()` | Derived subject only; sorted own-target invitations, including accepted/cancelled, with their projections. No lookup by arbitrary target. STABLE snapshot read; no admission effect. |
| 37 `read_resource(store,resource_key)` | Current active own membership plus matching grant to that exact episode. Return `{store,resource_key,body}` or deny uniformly. Shared store lock through transaction end. Owner status alone is not an implicit resource-read rule in this fixture. |
| 38 `read_store(store)` | Current active own membership after shared store lock; return `{store,actor,membership_id}`. It deliberately performs no auth.sessions lookup. |
| 38 `read_own_receipt(store,key)` | Same lock/admission rule; return the caller's JSON receipt or null for an unknown own key. Removed membership denies before lookup; history remains. |

Invitation projection is `{store,request_key,state,target_actor,expires_at,accepted_membership_id,membership_active}`; the last field is null before acceptance and otherwise the current flag of the accepted episode. It deliberately separates historical acceptance from current admission. Creation/acceptance/cancellation all return this shape. Membership and invitation IDs remain stable through retries.

Use 42501 for missing authenticated subject, wrong recipient, unavailable store or insufficient authority; missing invitations presented to acceptors get the same unavailable response. Authorized owners may receive P0002 for a missing invitation/member. Use 22023 for malformed key/deadline input and P0001 with fixed `DETAIL` values `invitation_expired`, `invitation_cancelled`, `invitation_accepted`, `invitation_payload_conflict` or `already_member` for business conflicts. Do not put email, tokens or private row contents in error details. Validate UUID/timestamp types before business execution; backend constraint errors remain distinct fixture/invariant failures. The client branches on code/detail, not prose or a guessed universal HTTP status.

### Transactions, competing operations and retries

37/38 use a single store row as the coordination point. Every invitation or membership mutation first locks that store FOR UPDATE, then checks current authority, then locks any invitation/membership row and changes it. Resource/store/receipt reads lock the store FOR SHARE, then check current membership and grants in later statements. All use Read Committed. This deliberately serializes writes within one store for a small teachable model; different stores remain independent. It does not replace lesson 35's more concurrent member-level admission protocol.

Administrative grant assignment/removal must also take that store's exclusive lock when performed alongside requests. Ordinary fixture reset runs only with its own requests stopped. The concurrency guarantee applies to writers following this protocol, not a privileged session bypassing it. Validate empty/NULL operation inputs explicitly; a NULL timestamp comparison must not bypass expiry validation.

Expiration is checked with `clock_timestamp()` after acquiring the lock, not with transaction-start `now()`. An invitation waiting past its deadline must fail even if it was valid when the request began. Use strict `expires_at > clock_timestamp()`; equality is expired. No client clock or learner-controlled delay enters the RPC. [Time functions](https://www.postgresql.org/docs/17/functions-datetime.html), [row locking](https://www.postgresql.org/docs/17/explicit-locking.html), [Read Committed](https://www.postgresql.org/docs/17/transaction-iso.html)

| Competing schedule | Selected outcome |
|---|---|
| Two accepts of one key | First commit creates M1; waiter returns M1. If creator rolls back, waiter may create the sole committed membership; sequence gaps are acceptable. |
| Cancel commits first | Waiting accept fails; no membership. |
| Accept commits first | Waiting cancel conflicts; M1 remains active until explicit removal. |
| Cancellation rolls back | Waiting acceptance can proceed if still within expiry. |
| Two different keys for one recipient/store | One active episode; second pending acceptance returns already_member. Both invitation records remain inspectable. |
| Remove active M1 versus accept a pending reinvitation | If acceptance runs first it sees already_member; removal then cancels pending invitations. If removal runs first, it cancels pending invitations and acceptance fails. A new invitation after removal is required. |
| Read admits before removal | Removal waits until the read transaction ends. Already returned data cannot be recalled. |
| Removal commits before read | Waiting read rechecks and denies; another store and accepted history are unchanged. |
| Reinvite after removal, then retry old removal | Old-ID removal is a no-op; new invitation and any new episode survive. |

Do not hold a database transaction open across Auth signup, confirmation, logout or mail delivery. Profile repair is its own transaction. Each invitation transition is atomic with its membership changes; a controlled error after membership insertion but before invitation acceptance must roll back both.

Application clients may retry a complete RPC after structured 40001/40P01 up to three attempts, retaining store/key/payload or the exact removal episode ID. A transport exception means outcome unknown: inspect/repeat the same operation; do not generate a replacement key. Permission and business conflicts are not automatically retried. Signup and logout do not inherit SQL command idempotency; uncertain provider results require reconciliation, not a local success flag.

### Provider adapter and test environment

Retain Node fetch and pg; no SDK or web framework. For the later batch, add a separate `labs/account-lifecycle-fixture.mjs` and local request helpers beside the new labs. Reuse existing configuration/manifest-reading utilities where their contracts fit, but do not extend or refactor the 33–35 schema allowlist or sign-in return shape. A new helper explicitly allows only schemas 36–38 and holds two session objects independently in memory. Report actor/session aliases, expiry, method/status/code and business observations, never bearer/refresh tokens or confirmation URLs.

Provider operations use `/auth/v1`: signup via POST `/signup`; confirmation through POST `/verify` with `type:signup` and privately obtained `token_hash`; password login via POST `/token?grant_type=password`; sign-out via POST `/logout?scope=local` or explicit `global`. The current upstream REST description supports these routes; it is not proof of the deployed service version. Confirm wire behavior against the selected runtime before live execution. [Upstream REST description](https://raw.githubusercontent.com/supabase/auth/master/openapi.yaml)

Lesson 36's eventual real lifecycle run uses public signup with email confirmation enabled in a separately designated disposable local project, signup token expiry 60 seconds, access JWT expiry 120 seconds, and captured mail. Change the dedicated course confirmation template to expose TokenHash privately; use a manual paste into the local process's non-logged input for verification. No redirect server or browser is needed for the chosen OTP/token-hash exercise. A successful verification response supplies credentials; a later password login independently confirms usability. Expired/reused confirmation tests must use provider-issued material, never a fabricated JWT or manually changed Auth row. [Email templates](https://supabase.com/docs/guides/auth/auth-email-templates)

Auth provisioning for other fixtures remains administratively confirmed and is labelled accordingly. Record fixture email/UUIDs in a separate ignored `.env.account-lifecycle.json` manifest and use an ignored `.env.account-lifecycle` environment file. Do not automatically reset the project, delete accounts or enable signup on an existing service. Later live setup uses `supabase/account-lifecycle/` as its separate CLI work directory, with configuration at `supabase/account-lifecycle/supabase/config.toml`, the same standalone CLI pin as the course, and only the 36–38 API schemas exposed. Invoke the CLI with that explicit work directory and start it separately from the previous local stack to avoid port collisions. No such configuration is created or service started during this research.

For session tests, use two independent password logins and assert distinct session IDs. Disable auto-refresh in the small caller by not implementing it. Run logout controls while enough token lifetime remains for the observation, then separately wait beyond recorded expiry plus the runtime's documented verifier leeway. If a token expires before the intended logout observation, re-establish the fresh fixture; do not accept an expiry rejection as a logout result. Explicitly record Auth settings, API gateway validation and any added session enforcement. If the deployed gateway denies revoked-session tokens earlier, record that configuration difference and adjust the described boundary; do not weaken the check to accept unexplained behavior.

No refresh success/reuse experiments are required. Administrator read-only inspection of the specific fixture session IDs, where supported, supplies logout-state evidence; it never deletes managed session rows. If inspection is unavailable, session revocation observation remains pending rather than substituting a local Boolean. Captured message, accepted verification, hosted delivery and human receipt of mail are four different observations. Hosted mail verification requires a separately authorized mailbox and disposable project later.

### Files, teaching order and completion gates

The later lesson implementation adds the three selected article stems at 36–38 and matching lab directories, each containing README, setup, solution, transfer and request files. Each README supplies aliases, reset, expected observations, independent transfer and explained answers. Setup 37/38 can share an authored pattern but not depend on another lab's installed tables. Transfers remain independent seed/rule changes, not a capstone that requires earlier running state.

Implement 36's post-login SQL first, then its provider boundary; implement 37's lifecycle and permission perimeter next; implement 38's two-session comparison last. Add separate SQL-only and live lifecycle checkers without changing the earlier runner's scope. The log's OB/IN/SE scenario identifiers are the acceptance contract. New helper changes require client-level checks; real native schedules require independent persistent sessions and a third observer before releasing fixture gates. Administrative injection must never become a public RPC delay/bypass parameter.

After the later implementation, update navigation, source coverage, exact topic sub-outcomes, review prompts and publication/verification records. Those root documents are not changed by this research. Learner readiness requires one unaided transfer attempt per lesson, retaining predictions, first assistance and explanations; automated reference execution cannot supply it. Local native, Auth/API, captured-mail, hosted-delivery and reader evidence must remain separate.

This research is complete when the two documents agree on these rules, sources are traceable, bounded probes are reproducible and the matrix covers every contract and race. Publication still depends on the later execution gates. The research does not complete lessons 36–38 or the pending live verification of 33–35.
