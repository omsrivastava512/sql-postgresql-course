# Account lifecycle: research log

15 November 2026, Asia/Kolkata. Companion to the [research and lesson specification](Account%20lifecycle%20-%20research%20and%20lesson%20specification.md). Scope: research and a decision-complete handoff for lessons 36–38; no lesson implementation, installation, service startup, hosted mutation, commit or push.

## Starting evidence and scope decisions

The authoritative repository is non-fork `omsrivastava512/sql-postgresql-course`, default branch `main`. Live GitHub metadata and recent commits were checked before editing. Local HEAD and live main both equal `52ee0936002aad1f476ab397b9d0208321dbe8e3`; `git rev-list --left-right --count HEAD...52ee0936002aad1f476ab397b9d0208321dbe8e3` returned `0 0`. All-state PR and issue collections were empty. Recent direct commits include authenticated-access implementation `0f984f7` and lifecycle research `60f6102`; neither implements this selected lesson specification. The tracked tree and staged diff started clean; only `learning/` was untracked.

Read the current authoring contract, publication queue, topic inventory, lesson 33's caller, and the two existing research branches: [authenticated lifecycle](Authenticated%20access%20-%20implementation%20decisions%20and%20lifecycle%20research.md#4-a-concrete-full-identity-lifecycle-branch) and [identity/permissions/sharing](../identity-permissions-and-sharing/How%20business%20apps%20model%20identity%20permissions%20and%20sharing.md). Existing research reports native races and a broader permission model. That historical evidence was not rerun and does not verify the proposed authenticated adapters.

The user chose research/specification only, existing-account invitations first, and a focused session boundary. Repository-only work and hosted placeholders remain in force. No new dependency is needed: the existing PGlite 0.5.10 and pg 8.16.3 suffice for bounded research and the future Node callers.

| Question | Decision and reason |
|---|---|
| Should this repeat the nine-chapter lifecycle survey? | No. Resolve L1/L3 and a bounded portion of L2 into three implementable lesson briefs. |
| Should profile creation be coupled to signup? | Main exercise uses explicit repair after authentication. A separate trigger comparison makes the transaction distinction observable. |
| What if the profile is missing but membership exists? | Repair profile only; preserve membership. Optional display completeness is not authority. |
| Does an invitation key act as a credential? | No. Acceptance binds a known UUID to the independently authenticated subject. Email-based resolution is deferred. |
| Do old grants survive rejoin as active authority? | No. Keep historical rows, create a fresh episode, and assign new grants explicitly. |
| What does a replayed accepted invitation do after removal? | Return its old episode and current inactive state. Never reactivate it. |
| Can a pending invitation circumvent removal? | First removal of an active episode cancels its actor/store's pending invitations. New admission requires a newly issued invitation. |
| Can a delayed removal retry remove a later membership? | No. It targets the old episode ID and does nothing when that episode is already inactive, including leaving newer invitations alone. |
| How much locking is taught? | One exclusive store lock for lifecycle mutations, shared store lock for coordinated reads. Prefer a clear small model; preserve lesson 35's separate member-lock contract. |
| Should logout automatically deny every retained access token? | No extra session lookup is installed in the selected lesson. Compare the documented provider effect with token expiry and current membership separately. |
| What remains conditional? | Exact deployed Auth/API versions, confirmation error codes, token leeway, session-inspection permissions and any gateway session checks. Record actual runtime evidence later; do not infer it from docs. |

## Primary sources inspected

All sources below were opened on 15 November 2026 and the relevant passage inspected. Dates refer to displayed publication/update dates where available; a vendor explanation is labelled accordingly. Source IDs are research references, not verification scenario IDs.

| ID | Attribution, date and source type | Passage and teaching use | Limit |
|---|---|---|---|
| R1 | Supabase documentation team, undated guide: [managing user data](https://supabase.com/docs/guides/auth/managing-user-data) | Auth-linked profiles and signup-trigger warning; motivates separating profile repair from account creation. | Documentation, not a production incident or proof our fixture works. |
| R2 | Supabase knowledge base, updated 4 November 2026: [database error saving new user](https://supabase.com/kb/troubleshooting/database-error-saving-new-user-RU_EwB) | Diagnostic categories, underlying logs and problems with direct managed-table insertion. | A generic API error alone does not identify which cause occurred. No broad repair commands from the article are run. |
| R3 | PostgreSQL project, version 17: [trigger behavior](https://www.postgresql.org/docs/17/trigger-definition.html) | Trigger and triggering statement share rollback. Defines the negative control. | Engine rule, not a claim about email or external side effects. |
| R4 | Supabase documentation team: [password authentication](https://supabase.com/docs/guides/auth/passwords), [signup reference](https://supabase.com/docs/reference/javascript/auth-signup) | Confirmation, redirect configuration and protected account-existence responses. A signup response is not an account inventory query. | SDK examples inform behavior; this batch selects a small fetch caller and no SDK dependency. |
| R5 | Supabase documentation team: [email templates](https://supabase.com/docs/guides/auth/auth-email-templates) | TokenHash template variable supports the selected manual, private confirmation experiment. | Captured local mail is not proof of hosted delivery or a reader completing the flow. |
| R6 | Maria Paktiti, WorkOS, 1 November 2024, [model your B2B SaaS with organizations](https://workos.com/blog/model-your-b2b-saas-with-organizations), vendor product explanation | Existing/new invitation recipient paths motivate checking the accepting account. | No WorkOS integration, domain admission policy or production incident is reproduced. |
| R7 | Maria Paktiti, WorkOS, 3 November 2026, [deactivate or delete](https://workos.com/blog/organization-membership-deactivate-vs-delete), vendor lifecycle explanation | Retained membership/reactivation versus deletion motivates explicitly choosing episode behavior. | Its service side effects do not describe our custom PostgreSQL membership updates. |
| R8 | Supabase documentation team, updated 10 September 2026: [signing out](https://supabase.com/docs/guides/auth/signout) | Explicit scopes and continued lifetime of issued access tokens inform SE3/SE4. | Provider contract; its observability still needs live execution. |
| R9 | Supabase documentation team, updated 19 October 2026: [sessions](https://supabase.com/docs/guides/auth/sessions) | Session identifiers and the extra session-record check distinguish optional enforcement from JWT validation. | Rotation/reuse discussion is outside this selected lesson. |
| R10 | Supabase Auth project, moving upstream `master`: [OpenAPI description](https://raw.githubusercontent.com/supabase/auth/master/openapi.yaml), inspected 15 November 2026 | POST signup/verify/logout routes, logout scope query and token-hash verification shape. | Declares version latest; not a deployed version pin. Record the actual image/release and verify compatibility before future live use. |
| R11 | PostgreSQL project, version 17: [constraints](https://www.postgresql.org/docs/17/ddl-constraints.html), [locking](https://www.postgresql.org/docs/17/explicit-locking.html), [isolation](https://www.postgresql.org/docs/17/transaction-iso.html), [time functions](https://www.postgresql.org/docs/17/functions-datetime.html) | Partial uniqueness, scoped references, lock/recheck ordering and wall-clock expiry support the selected SQL model. | Current documentation does not demonstrate the new concurrent schedules. |
| R12 | Miki Pokryvailo, Nile, 26 July 2022: [shipping multi-tenant SaaS using RLS](https://www.thenile.dev/blog/multi-tenant-rls), firsthand engineering account | The testing gotchas describe privileged-role mistakes and stale thread-local request identity. Motivates ordinary-credential tests and mixed-user sequences. | Different identity propagation implementation; not evidence of a PostgREST vulnerability. |

The targeted search for a close onboarding failure account found Supabase's diagnostic material but no newly verified production account suitable for lesson 36. Greg Foster's Graphite onboarding-roulette article surfaced in search, but the original `.com` and `.dev` URLs returned 404 on opening. It is excluded as grounding; search snippets and a secondary news report are not substitutes for reading the original. No company anecdote is invented to fill the gap. Lesson 36 will use an explicitly synthetic failure grounded in R1–R5; the limitation belongs in its eventual SOURCES coverage entry. R6/R7 are useful practitioner/product explanations, not incident evidence.

## Verification matrix for later implementation

This matrix specifies future acceptance tests; none of the OB/IN/SE rows is claimed passed by this research. The small P-series probe below tests selected engine assumptions only.

Evidence labels: **SQL** means a bounded SQL reference test with synthetic identity; **API** means real ordinary-user Auth/Data API requests plus independent stored-state observations; **NATIVE** means persistent separate SQL sessions and a third observer, with API requests where specified; **MAIL** means actual provider-issued confirmation material from a controlled mail path; **READER** means an unaided human attempt. API/MAIL run locally first and then in a separately authorized hosted project. A missing environment remains pending.

For every recorded run retain scenario ID, fixture version, database/Auth/API versions, relevant role, aliased subject/session, initial rows, HTTP method/status/structured code, observed final rows and result. All denials require an independent check of unchanged protected state. Never log credentials, full connection URLs or confirmation links. Capture reported errors rather than replacing them with guessed provider codes.

### Onboarding cases

| ID | Initial state and actor | Operation | Expected response and final records | Required evidence |
|---|---|---|---|---|
| OB1 | Confirmed Alice; no profile/membership | Login, inspect, repair twice | Same actor/profile; NULL name; one profile, no new account or membership | SQL + API |
| OB2 | Alice profile has name | Repeat repair; then own-name PATCH | Repair preserves name; PATCH changes only name; membership unchanged | SQL + API |
| OB3 | Alice's account committed; no profile | Inject failure in later profile insertion | Rejected repair; account remains, no profile/membership | SQL + API |
| OB4 | No new account/profile | Failing AFTER trigger during synthetic account INSERT | Trigger error; neither new row survives | SQL; optional later local Auth trigger experiment recorded separately |
| OB5 | Alice has North membership but no profile | Repair profile | North membership ID/activity unchanged; one profile | SQL + API |
| OB6 | Alice, Outsider and anonymous caller | Attempt other profile PATCH, direct INSERT, authority metadata | No other-profile change or new membership; anonymous RPC denies | SQL + API |
| OB7 | Fresh unconfirmed account; confirmation enabled | Signup, attempt login, verify valid provider-issued token, login again | Confirmation gates login; verified account gets its original UUID; still no profile/membership until explicit operations | API + MAIL |
| OB8 | Unconfirmed account; unconsumed confirmation token | Wait beyond configured confirmation lifetime, submit original token | Verification rejects; account remains unconfirmed; no application authority | API + MAIL |
| OB9 | Account confirmed by one token | Submit that token again | No new confirmation/session authority from token reuse; inspect provider rejection and unchanged application rows | API + MAIL |
| OB10 | Known fixture signup address; response uncertain/repeated | Repeat provider signup under recorded settings | Do not infer existence/new UUID from public response; admin reconciliation shows the specific fixture account and no application grants | API + MAIL |
| OB11 | Valid actor; profile missing or named | Invalid name/foreign actor-column PATCH | Invalid name rejects; actor update denied; no partial profile changes | SQL + API |
| OB12 | Student with no enrolment | Independent profile repair transfer | One own profile; no enrolment and no other-student mutation | SQL + API + READER |

### Invitation cases

Each starts from a fresh lesson-37 reset unless its row says otherwise. I1/I2 here are illustrative invitation key values, not the older batch's scenario IDs. M1/M2 are observed episode IDs, not assumed sequence numbers. For races acquire the first transaction's lock, use `pg_blocking_pids` from a third connection to locate the waiter, then release commit/rollback; sleeping alone is not proof of contention.

| ID | Initial state and actor | Operation or schedule | Expected response and final records | Required evidence |
|---|---|---|---|---|
| IN1 | Bob owns North; Alice not North member | Create I1, replay equal creation | One pending invitation, same projection; no membership | SQL + API |
| IN2 | I1 exists | Same key, changed target or deadline | Payload conflict; original invitation unchanged | SQL + API |
| IN3 | Outsider or South owner Reader | Create/cancel North invitation | Authority rejection; no North mutation | SQL + API |
| IN4 | Pending I1 targets Alice | Outsider accepts known I1; anonymous accepts | Unavailable/authority rejection; no target information or membership | SQL + API |
| IN5 | Pending valid I1; Alice | Accept twice | One active M1; accepted invitation references M1; no implicit resource grant | SQL + API |
| IN6 | Pending I1 at/past expiry | Alice accepts | invitation_expired; pending historical row remains, no M1 | SQL + API |
| IN7 | Pending valid I1 | Block accept on store until deadline passes | Expiry check after wait rejects, despite earlier transaction start | NATIVE + API |
| IN8 | Pending I1 | Cancel twice, then Alice accepts | One cancelled row; repeated cancellation has no new effect; accept denies | SQL + API |
| IN9 | Accepted I1 | Bob cancels | invitation_accepted conflict; M1 remains active | SQL + API |
| IN10 | Pending I1 | Two Alice accepts; creator commits | Waiter blocks at store coordination; both return M1; one committed episode | NATIVE + API |
| IN11 | Pending I1 | Creator fails after inserting membership, waiter accepts | First rollback leaves no partial acceptance; waiter creates sole committed episode; sequence gap permitted | NATIVE + API |
| IN12 | Pending I1 | Cancel first/commit, then waiting accept | Waiter denies; invitation cancelled; no membership | NATIVE + API |
| IN13 | Pending I1 | Accept first/commit, then waiting cancel | M1 active; cancellation conflicts | NATIVE + API |
| IN14 | Pending I1 | Cancel first/rollback, then waiting accept | Acceptance succeeds if still in time; rolled-back cancellation absent | NATIVE + API |
| IN15 | Two pending keys for Alice, both created before any accept | Concurrent accepts | One active M1; other already_member conflict, second invitation stays pending | NATIVE + API |
| IN16 | M1 active and granted stock-report; Alice also active South | Remove M1, replay accepted I1 | M1 inactive; grant retained/ineffective; accepted replay reports inactive M1; South unchanged | SQL + API |
| IN17 | M1 removed; old grant retained | New I2 accepted | New M2, no copied grant; resource read denies until separate admin assignment | SQL + API |
| IN18 | Active M1 and another pending invitation for same actor/store | Remove versus pending acceptance, both orderings | No new episode through that pending invitation; removal cancels pending keys | NATIVE + API |
| IN19 | Removed M1; newly pending I2 or accepted M2 | Retry removal of M1 | No effect on I2/M2 or later grants; original removal timestamp retained | SQL + API |
| IN20 | North membership/resource plus a South ID | Inject mismatched store/member/resource references as admin; attempt direct internals as ordinary caller | Composite FK rejects admin mismatch; API/grant boundary rejects ordinary writes | SQL + API |
| IN21 | Original acceptance or cancellation response unavailable | Repeat exact operation after controller verifies commit | Original projection; no extra episode or unintended state transition | API; controlled result suppression is not a network-outage claim |
| IN22 | Former guest with old confidential-file grant | Independent remove/reinvite transfer | New participation without old authority; old result/grant still explainable | SQL + API + READER |

### Session and authority cases

Use fresh isolated branches for logout and removal. A and B are two login sessions for Alice, not two variable names for the same token. No refresh loop runs. Assertions about retained tokens require enough remaining lifetime; all saved tokens stay private.

| ID | Initial state and actor | Operation or schedule | Expected response and final records | Required evidence |
|---|---|---|---|---|
| SE1 | Alice active in North/South | Two separate logins; read both stores | Same actor, different session IDs; both memberships visible through authorized commands | API |
| SE2 | Original valid token retained privately | Wait beyond exp and recorded verifier leeway; request; fresh login control | Old request rejected by verifier, fresh login works where membership active; no application rows altered | API |
| SE3 | Fresh A/B; memberships active | Logout A with local scope; inspect sessions; use retained unexpired A token and B | A provider session gone, B remains; retained token access follows declared JWT-only path; application membership unchanged | API + scoped admin session observation |
| SE4 | Fresh A/B; memberships active | Logout A with global scope; inspect both; test retained unexpired tokens | Both provider sessions gone; distinguish token lifetime from provider rows; memberships/history unchanged | API + scoped admin session observation |
| SE5 | A/B valid; Alice active in two stores | Bob removes North; request with each unchanged token | Both deny North, both permit South; subject unchanged; North receipt retained | SQL + API |
| SE6 | North removed; South active | Fresh Alice login | New session still denied North; South allowed | SQL + API |
| SE7 | Alice North read transaction admitted | Removal waits, then commits; later read | First read can finish, removal blocked until transaction end, later North read denies | NATIVE + API; identify native claim-setting probes separately |
| SE8 | Removal holds store lock | Commit removal before waiting read continues | Waiting read denies; no receipt deletion or South change | NATIVE + API |
| SE9 | Removal holds store lock | Roll back removal, release waiting read | Read succeeds; membership remains active | NATIVE + API |
| SE10 | Alice valid/removed North, Bob owner without member grant, anonymous | Alternate and overlap callers and Alice sessions | Each returns only its contract's result; no identity/result contamination | API |
| SE11 | Alice removed; North receipt stored | Read receipt, then inspect as admin | Caller denied before lookup; exact original JSON and actor/store/key unchanged | SQL + API |
| SE12 | Private membership/receipt tables | Ordinary user attempts direct mutation and metadata-based authority | Denied; private rows unchanged; metadata does not create admission | SQL + API |
| SE13 | Alice member; expired token or absent subject | Call commands with altered/expired/no token | Validation or authority rejection at the recorded boundary; no application mutation | API |
| SE14 | Contractor in two projects and sessions | Independent remove-one-project exercise | One project denied, other retained; new login grants nothing; historical work persists | SQL + API + READER |

Cross-cutting client checks: preserve operation identity under bounded 40001/40P01 retries, stop after three attempts, never retry a business conflict automatically, and classify transport errors as unknown outcome. Include fixture reset twice, schema-cache readiness, role/default-grant inspection, own-only metadata projections, and no secret output. These requirements accompany every applicable matrix row; they are not satisfied by a string search for the scenario IDs.

## Bounded SQL probe and reproduction

This small probe answers three design questions: whether trigger failure differs from a later failed write, whether active-only uniqueness permits retained old grants without reactivation, and whether the current wall clock differs from the transaction-start clock. It deliberately uses a synthetic `account` table and arbitrary text IDs, not Supabase Auth. It does not implement the lesson API or invitation functions and cannot establish a race, JWT validation, logout or mail behavior.

From the repository root, run the JavaScript block below with the installed dependencies (for example pipe it to `node --input-type=module -`). It creates an in-memory database, prints its version and assertion count, then closes it. No service, credential, dependency installation or persistent database is used.

```javascript
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
const db = new PGlite();
let checks = 0;
const equal = (a, b) => { assert.deepEqual(a, b); checks++; };
async function rows(sql, expected) { equal((await db.query(sql)).rows, expected); }
async function denied(sql, code) {
  await assert.rejects(db.query(sql), error => error.code === code);
  checks++;
}
try {
  console.log((await db.query('SELECT version() AS version')).rows[0].version);
  await db.exec(`CREATE TABLE account(id text PRIMARY KEY);
    CREATE TABLE profile(actor text PRIMARY KEY REFERENCES account, name text);
    CREATE FUNCTION fail_profile() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'controlled failure' USING ERRCODE='23514'; END $$;
    CREATE TRIGGER fail_profile BEFORE INSERT ON profile FOR EACH ROW EXECUTE FUNCTION fail_profile();
    CREATE FUNCTION coupled_signup() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN INSERT INTO profile VALUES(NEW.id,NULL); RETURN NEW; END $$;
    CREATE TRIGGER coupled_signup AFTER INSERT ON account FOR EACH ROW EXECUTE FUNCTION coupled_signup();`);
  await denied("INSERT INTO account VALUES('alice')", '23514');
  await rows('SELECT count(*)::int AS n FROM account', [{n:0}]);
  await rows('SELECT count(*)::int AS n FROM profile', [{n:0}]);
  await db.exec("DROP TRIGGER coupled_signup ON account; INSERT INTO account VALUES('alice');");
  await denied("INSERT INTO profile VALUES('alice',NULL)", '23514');
  await rows('SELECT count(*)::int AS n FROM account', [{n:1}]);
  await db.exec(`DROP TRIGGER fail_profile ON profile;
    INSERT INTO profile VALUES('alice',NULL) ON CONFLICT(actor) DO NOTHING;
    UPDATE profile SET name='Alice' WHERE actor='alice';
    INSERT INTO profile VALUES('alice',NULL) ON CONFLICT(actor) DO NOTHING;`);
  await rows('SELECT * FROM profile', [{actor:'alice',name:'Alice'}]);
  await db.exec(`CREATE TABLE membership(id int PRIMARY KEY,store text NOT NULL,actor text NOT NULL REFERENCES account,active boolean NOT NULL,UNIQUE(store,id));
    CREATE UNIQUE INDEX one_active ON membership(store,actor) WHERE active;
    CREATE TABLE resource(store text,resource text,PRIMARY KEY(store,resource));
    CREATE TABLE resource_grant(store text,member_id int,resource text,PRIMARY KEY(store,member_id,resource),
      FOREIGN KEY(store,member_id) REFERENCES membership(store,id),
      FOREIGN KEY(store,resource) REFERENCES resource(store,resource));
    INSERT INTO membership VALUES(1,'North','alice',true),(2,'South','alice',true);
    INSERT INTO resource VALUES('North','report'),('South','report');
    INSERT INTO resource_grant VALUES('North',1,'report');`);
  await denied("INSERT INTO membership VALUES(3,'North','alice',true)", '23505');
  await denied("INSERT INTO resource_grant VALUES('South',1,'report')", '23503');
  await db.exec("UPDATE membership SET active=false WHERE id=1; INSERT INTO membership VALUES(3,'North','alice',true);");
  await rows("SELECT id FROM membership WHERE active ORDER BY id", [{id:2},{id:3}]);
  await rows("SELECT m.id FROM membership m JOIN resource_grant g ON(g.store,g.member_id)=(m.store,m.id) WHERE m.active", []);
  await rows('SELECT count(*)::int AS n FROM resource_grant', [{n:1}]);
  await denied('UPDATE membership SET active=true WHERE id=1', '23505');
  await db.exec('BEGIN');
  await db.exec('SELECT pg_sleep(0.03)');
  await rows("SELECT now()=transaction_timestamp() AS fixed, clock_timestamp()>now() AS advanced", [{fixed:true,advanced:true}]);
  await db.exec('ROLLBACK');
  console.log('PASS '+checks+' bounded SQL assertions; no Auth, HTTP, mail or concurrent-session evidence.');
} finally { await db.close(); }
```

The exact embedded block was executed on 15 November 2026 using PGlite 0.5.10/PostgreSQL 18.6 (wasm32). It passed **13 bounded SQL assertions** and closed the in-memory engine. The rejected coupled signup left zero accounts/profiles; the later rejected profile write retained the account; repair preserved the existing name; active-only uniqueness and composite references rejected the intended writes; rejoining retained an ineffective old grant; and the wall clock advanced beyond the fixed transaction time. This supports the selected constraints and rollback explanation only. No native PostgreSQL 17, Auth, HTTP, mail, logout or concurrent schedule was executed; all OB/IN/SE acceptance rows remain pending.

## Handoff and acceptance audit

The specification supplies three lesson briefs; exact application operations and errors; trust, storage and privilege boundaries; record lifetimes; lock ordering and retries; known-account binding; provider adapter routes with version caveats; reset/provisioning boundaries; transfer answers; and future local/hosted/reader gates. It keeps all consequential fictional policy choices explicit rather than borrowing them silently from a provider.

Only two new Markdown documents and one short navigation addition to the prior lifecycle memo belong to this delivery. Existing lessons, root coverage/publication records, dependencies and `learning/` remain unchanged. No OB/IN/SE scenario is promoted to passed merely because its implementation is specified.

Final checks on 15 November 2026: the exact embedded probe passed 13 assertions; the matrix has 48 distinct cases (12 OB, 22 IN, 14 SE); the three documents passed table-width, balanced-fence, encoding and trailing-whitespace checks. The unmodified full link command still reports the pre-existing `thread://` link in `learning/Full-Stack-Backend-Curriculum.md`. Running the same checker from memory with only `learning/` excluded passed **1,234 local references in 105 Markdown files**. The checker file was not changed. SHA-256 comparisons confirmed all four learning files unchanged.

The requirement review checked the briefs against their operation tables and scenario matrix, including accepted replay after removal, expiry after waiting, pending-invitation cancellation, old removal retries after rejoin, and receipt retention. The prior memo's historical findings are preserved; its only change is the follow-up link paragraph. No lesson tests were rerun as evidence for this new design: its only new execution is the bounded probe above. No files were staged, no Git history was changed, and no service or hosted project was used.
