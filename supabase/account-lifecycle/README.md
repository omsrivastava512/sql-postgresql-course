# Account-lifecycle lab environment

Lessons [36](../../labs/36-onboarding-repair/README.md), [37](../../labs/37-membership-invitations/README.md) and [38](../../labs/38-sessions-and-access/README.md) have independent database fixtures. This guide prepares later live verification. The current task is repository files only: no service is installed or started by these files, and live results remain pending.

## Checks without a service

From the repository root, with the existing npm dependencies:

```powershell
node tests/verify-account-lifecycle-sql.mjs
node tests/verify-account-lifecycle-client.mjs
```

The first uses synthetic Auth tables and claim context in PGlite. The second replaces fetch with controlled responses. Neither tests a real login, mail message, logout, gateway, hosted project or competing database connection.

## Later dedicated local project

Use the same standalone Supabase CLI **3.1.0** pin and checksum recorded in the [earlier environment guide](../README.md#pinned-local-tooling). This fixture has its own CLI work directory, `supabase/account-lifecycle`, and [configuration](supabase/config.toml). Start it separately from the earlier stack: both configurations use the same local ports. These are instructions for a later authorized runtime session, not a request to install Docker or WSL now.

```powershell
supabase --workdir supabase/account-lifecycle start
supabase --workdir supabase/account-lifecycle status
```

Only the 36–38 API schemas are exposed; all private schemas remain unexposed. The disposable configuration enables public signup and email confirmation, sets confirmation-token expiry to 60 seconds and access-token expiry to 120 seconds, and captures local mail. Its dedicated [confirmation template](supabase/templates/confirmation.html) displays TokenHash for private terminal input. Do not apply these signup/lifetime/template settings to an existing application. Configuration syntax still needs verification against the pinned running CLI. [CLI configuration reference](https://supabase.com/docs/guides/local-development/cli/config), [email templates](https://supabase.com/docs/guides/auth/auth-email-templates)

Privately copy actual connection values into ignored `.env.account-lifecycle` at the repository root:

```dotenv
COURSE_AUTH_DISPOSABLE=yes
COURSE_SUPABASE_URL=http://127.0.0.1:54321
COURSE_SUPABASE_PUBLISHABLE_KEY=REPLACE_WITH_PUBLISHABLE_OR_LOCAL_ANON_KEY
COURSE_SUPABASE_ADMIN_KEY=REPLACE_WITH_ADMINISTRATIVE_KEY
COURSE_DATABASE_URL=REPLACE_WITH_PERSISTENT_POSTGRESQL_URL
COURSE_LIFECYCLE_MANIFEST=.env.account-lifecycle.json
COURSE_JWT_LEEWAY_SECONDS=REPLACE_WITH_VERIFIED_RUNTIME_LEEWAY
```

Use a direct or session-mode PostgreSQL connection for persistent transaction schedules, not transaction pooling. Record deployed database, Auth, API and CLI versions; actual key types, token lifetime and verifier leeway; and whether the gateway adds live session enforcement. Obtain leeway from the running service's configuration/documentation rather than guessing from a rejection. No real hosted project has been selected: [hosted.env.example](hosted.env.example) contains placeholders.

## Provision and reset only the selected fixture

```powershell
node --env-file=.env.account-lifecycle labs/account-lifecycle-fixture.mjs users
node --env-file=.env.account-lifecycle labs/account-lifecycle-fixture.mjs reset 36
node --env-file=.env.account-lifecycle labs/account-lifecycle-fixture.mjs reset 37
node --env-file=.env.account-lifecycle labs/account-lifecycle-fixture.mjs reset 38
```

Provisioning creates four administratively confirmed synthetic accounts and records their UUIDs/passwords in the ignored manifest. It does not test mail. An uncertain provisioning attempt is preserved and will not be blindly repeated; reconcile that specific email through the administrator interface and record its UUID before continuing. Do not print the manifest or send it to a report.

Reset validates that the recorded accounts exist through the SQL connection, then replaces only that lesson's API/private schemas and seeds its own starting rows. Stop that fixture's requests first. It does not reset the project or delete Auth accounts. `--unsolved` omits the reference functions; `transfer <36|37|38>` resets and loads an independent transfer seed. Transfers receive the recorded UUIDs through transaction-local settings set by the administrator helper.

The request modules use publishable keys and ordinary user tokens. The administrative key is confined to provisioning; SQL administrators observe counts, retained history, specific provider sessions and blocking schedules. Never substitute an administrative request for an ordinary permission test.

## Captured-mail scenarios

Use fresh disposable addresses for the live signup scenarios, separate from the four confirmed aliases. Keep their credentials in a private record. With confirmation enabled, perform signup, record the provider status without exposing its body, and reconcile that exact email/UUID administratively. Attempt password login before confirmation; it must not supply a usable session. Read the captured message privately, then use the lesson-36 `confirm` action's hidden input to submit its TokenHash. Verify confirmation and a later independent password login against the same account ID. Application profile and membership tables remain unchanged until explicit operations.

For expiry, use a different fresh account and an unconsumed provider-issued token. Record the issue time, wait beyond the configured 60-second lifetime, then submit the original value. Inspect rejection and unchanged confirmation/application state. For reuse, submit a previously successful confirmation token again and check that it grants no additional authority. Do not expose hashes in logs or manufacture tokens.

For uncertain/repeated signup, repeat the same synthetic address under recorded settings and reconcile only that account. Public responses may obscure existence; a response is not permission to assume a new UUID or new application grants. Respect the service's recorded mail rate limit between requests. Do not retry signup automatically with the SQL command retry policy.

Captured message, accepted verification, hosted delivery and a person's actual receipt of mail are four distinct evidence fields. Hosted delivery requires a separately authorized mailbox and disposable project. `example.test` fixture addresses are not evidence of internet delivery.

## Later integration and evidence

Create ignored `.env.account-lifecycle-runtime.json` from observations of the designated running project. Supply actual version strings rather than the placeholders here:

```json
{
  "authVersion": "RECORD_DEPLOYED_AUTH_VERSION",
  "dataApiVersion": "RECORD_DEPLOYED_POSTGREST_VERSION",
  "emailConfirmation": true,
  "otpExpirySeconds": 60,
  "sessionEnforcement": false,
  "capturedMail": true
}
```

`sessionEnforcement: false` records the chosen JWT-validation-plus-membership path, without an additional live session lookup. If the actual deployment differs, investigate and document that difference before interpreting the checker. `COURSE_LIFECYCLE_RUNTIME_FILE` can select a different ignored runtime record. `COURSE_JWT_LEEWAY_SECONDS` records the actual verifier leeway separately. The checker reads this declared configuration; the file itself is not proof of deployed behaviour.

```powershell
node --env-file=.env.account-lifecycle tests/verify-account-lifecycle.mjs
node --env-file=.env.account-lifecycle tests/verify-account-lifecycle.mjs --mail
```

Both commands reset the lifecycle fixtures and perform real writes in the designated disposable project. They are not read-only diagnostics. The default run reports OB7–OB10 pending; `--mail` additionally pauses for private captured-token input and runs those scenarios. Both report reader attempts and hosted delivery separately pending. The runtime checker deliberately changes ordinary fixture user metadata as a negative authority control, then signs in again; metadata does not grant membership. It installs temporary administrative triggers only on its application fixture tables, removes them in cleanup, and never edits managed Auth/session rows directly.

The mail checker records each new synthetic signup address/password before attempting it and its observed UUID afterward in the same ignored manifest's `signupAttempts` array. An interrupted attempt stays marked for reconciliation; token hashes are never persisted. Use these exact records for later account inspection instead of broad account cleanup.

The [research matrix](../../research/database-design/authenticated-access/Account%20lifecycle%20-%20research%20log.md#verification-matrix-for-later-implementation) defines OB1–OB12, IN1–IN22 and SE1–SE14. Real request checks, native schedules, captured mail, hosted repetition and unaided reader attempts must be recorded separately. Native schedules require two persistent workers plus a third observer that confirms `pg_blocking_pids` before release. Token expiry must use the original provider-issued token and recorded leeway. A local success flag is not session revocation evidence.

For later hosted repetition, copy the placeholder template to a separate ignored environment file and keep a separate manifest. Expose only the three API schemas. Record any runtime differences instead of interpreting every denial as the intended boundary. Do not reset the whole project or delete unrelated users. The [verification record](../../VERIFICATION.md) is the place for dated outcomes and limitations; current offline checks are not publication approval.
