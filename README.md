# CharMeet

CharMeet is a self-hosted meeting workspace for [CharTaab](https://chartaab.ir). The current development build supports workspace accounts, meeting links, scheduling, invitations, and calendar export. Live rooms, guest admission, and moderator controls are still in development.

## Run the development build

Install Docker Engine with Compose v2 or Docker Desktop. From the repository root:

```sh
docker compose up --build -d --wait
docker compose exec api charmeet admin create --username admin --email admin@example.org
```

Open <http://localhost:8787>. The CLI prompts for the password without echoing it. Sign in with that password and complete two-factor authentication using an authenticator app. Save the recovery codes offline. In **Administration**, create member accounts and deliver their temporary passwords over a private channel. Members change their temporary passwords on first sign-in. Temporary passwords expire after 72 hours.

The default gateway binds to the local machine. PostgreSQL and the API have no published ports. Compose generates separate database administrator, migrator, runtime, and MFA credentials. Keep the named volumes together if moving the workspace. Use `docker compose stop` to stop it while preserving data. The current build is for local evaluation.

## Use the workspace

- **Overview** lists upcoming meetings, invitations, and history. Create an instant meeting link or schedule a meeting in an IANA time zone.
- **Meeting details** lets organizers reschedule, manage invitations and co-hosts, rotate links, cancel meetings, and download an iCalendar file. Guests who open a link see minimal meeting information.
- **Calendar** lists scheduled meetings in the browser’s time zone. **Settings → Change password** lets each user update their password with their current password. Settings also controls appearance, language, profile, optional member MFA, and sessions.
- **Administration → Accounts** lets administrators search for any account and set a temporary password, including for other administrators. Resets revoke existing sessions and require a new password at the next sign-in. Administration also provisions accounts, disables or re-enables accounts, manages who can create meetings and whether guests can join across the workspace, and shows recent audit events and service health.

## Develop and verify

Use Node 24.7 or later in the Node 24 series and the pnpm version in `package.json`.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm design:validate
pnpm build
pnpm test
docker compose -p charmeet-verification up --build -d --wait
pnpm exec playwright install chromium
pnpm test:integration
```

Use the dedicated verification project for the browser suite. Shut down another Compose project serving port 8787 first. The browser suite creates synthetic users and meetings in the verification database. It uses a synthetic capture stream to exercise the preview interface. The [conferencing proof](conferencing/proof/README.md) runs separately against pinned images.

Run `pnpm dev` for hot reload against the running local gateway. Open <http://127.0.0.1:5173>.

Check application status with `docker compose ps -a`, `docker compose logs --tail 100 api db gateway`, and `docker compose exec api charmeet doctor --format json`. The CLI also provides `admin list`, `admin reset-password`, and `admin revoke-sessions`. Password-taking commands accept interactive entry or a private file via `--password-file`.

If an administrator has lost their authenticator and recovery codes, a server operator can run `docker compose exec api charmeet admin recover-mfa --username admin --confirm admin`. This revokes that administrator's sessions and recovery codes and requires MFA re-enrollment at the next sign-in.

## Design and architecture

All implemented portal routes load the same bundled CharTaab light and dark tokens. The checked-in Specimen snapshot is checksum-validated during builds. See the [theme workflow](packages/specimen/README.md) and [implementation status](docs/implementation-status.md).

The [architecture and implementation specification](CharMeet_Product_Architecture_and_Implementation.md) describes release requirements. The [implementation status](docs/implementation-status.md) records the scope and verification of this development build.
