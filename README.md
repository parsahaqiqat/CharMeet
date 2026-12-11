# CharMeet

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/github/readme-header-dark.png">
  <img alt="CharMeet — meetings on your own server, in Persian and English" src="brand/github/readme-header-light.png">
</picture>

**Created by [CharTaab](https://chartaab.ir).**

CharMeet is a self-hosted meeting workspace for teams, with an English and Persian interface. The development build lets members schedule meetings, share links, manage invitations, and export calendar files. It also provides an API for creating meeting links and an MCP server for connected assistants.

**Development status:** Meeting links open a meeting page. Live video rooms, guest admission, and moderator controls are still in development. See the [implementation status](docs/implementation-status.md) for the current scope.

## Features

- **Meeting management** — Create instant or scheduled meetings, invite workspace members, assign co-hosts, rotate links, and export calendar files.
- **Accounts and security** — Manage users and meeting creation permissions. Users can change their passwords and optionally enable two-factor authentication.
- **Integrations** — Create meeting links with a user-managed API key or connect an MCP client with individually approved permissions.
- **Self-hosting** — Run the portal, API, and database with Docker Compose. The portal uses CharMeet’s published light and dark theme. See the [brand kit](brand/README.md).

## Install and run locally

1. Install Git and Docker Engine with the Compose v2 plugin, or Docker Desktop. Start Docker and check that `docker info` and `docker compose version` work.
2. Clone the repository and build the containers. The first build needs access to the container and package registries. The containers include the application runtime and PostgreSQL.

   ```sh
   git clone https://github.com/parsahaqiqat/CharMeet.git
   cd CharMeet
   docker compose up --build -d --wait
   docker compose ps -a
   ```

3. After the API is healthy, create your first administrator. Replace the example email with your own. Use a password of at least 14 characters when prompted.

   ```sh
   docker compose exec api charmeet admin create --username admin --email admin@example.org
   ```

4. Open <http://localhost:8787> in a browser. Sign in and open the workspace. You can enable two-factor authentication under **Settings** and save the recovery codes offline. Use **Administration → Accounts** to provision other users. Share temporary passwords through a private channel. They expire after 72 hours and must be replaced at the next sign-in.

The default configuration is loopback-only and intended for local evaluation. Compose creates the database and application secrets in Docker volumes. The bundled theme works without a design-service credential during installation, builds, and runtime.

Use the exact address shown above. If you use `127.0.0.1` or another hostname instead of `localhost`, update `CHARMEET_ORIGIN` to match it exactly.

If port 8787 is already in use, copy `.env.example` to `.env` and change both settings together. For example, set `CHARMEET_ORIGIN=http://localhost:8788` and `CHARMEET_HTTP_MAPPING=127.0.0.1:8788:8788`, then rerun the startup command and open the matching URL.

## Connect a domain

To let other people reach your workspace, point a domain such as `meet.example.com` to the server's public IP address. Open TCP ports 80 and 443 in the server firewall and forward them to the server if it is behind a router. Caddy uses these ports to obtain and renew an HTTPS certificate. The domain must be reachable from the internet for automatic certificate issuance.

On the server, create a local configuration file and replace the example domain with your own:

```sh
cp .env.example .env
```

Set `CHARMEET_ORIGIN=https://meet.example.com` in `.env`. Keep the existing `CHARMEET_HTTP_MAPPING` value. Start the stack with the public port configuration:

```sh
docker compose -f compose.yaml -f compose.public.yaml up --build -d --wait
docker compose -f compose.yaml -f compose.public.yaml ps -a
```

Create the first administrator if this is a new installation. Replace the example email with your own and enter a password when prompted.

```sh
docker compose -f compose.yaml -f compose.public.yaml exec api charmeet admin create --username admin --email admin@example.org
```

Open `https://meet.example.com`. Initial certificate issuance can take a few minutes. Use the same HTTPS address for invitations and the MCP endpoint at `https://meet.example.com/mcp`. When running future Compose commands for this deployment, include both `-f compose.yaml -f compose.public.yaml`. To switch an existing local installation to a domain, run the command above after updating `.env`. Accounts and meetings remain in the named volumes.

If the gateway cannot start, check whether another service already uses ports 80, 443, or the loopback port 8787. You can change the loopback mapping in `.env` if port 8787 is occupied. If HTTPS fails, check the domain's DNS, firewall and port forwarding, then inspect `docker compose -f compose.yaml -f compose.public.yaml logs --tail 100 gateway`.

## Stop, restart, and rebuild

| Task | Command |
| --- | --- |
| Stop and keep data | `docker compose stop` |
| Start existing containers | `docker compose up -d --wait` |
| Rebuild after updating the checkout | `docker compose up --build -d --wait` |
| Remove containers while keeping data | `docker compose down` |

The named volumes hold the database, credentials, and gateway state. Preserve them together when moving the installation. Adding `--volumes` to `down` deletes saved accounts, meetings, and generated credentials.

If startup fails, run `docker compose ps -a` and `docker compose logs --tail 100 bootstrap db migrate api gateway`. The bootstrap and migration containers should show exit code 0. Once the API is running, `docker compose exec api charmeet doctor --format json` reports the schema and service status.

## Use the workspace

- **Overview** lists upcoming meetings, invitations, and history. Create an instant meeting link or schedule a meeting in an IANA time zone.
- **Meeting details** lets organizers reschedule, manage invitations and co-hosts, rotate links, cancel meetings, and download an iCalendar file. Guests who open a link see minimal meeting information.
- **Calendar** lists scheduled meetings in the browser’s time zone. **Settings → Change password** lets each user update their password with their current password. Settings also controls appearance, language, profile, and sessions. Any account can enable or turn off two-factor authentication in Settings. To turn it off, enter your password and a fresh authenticator code or recovery code.
- **Administration → Accounts** lets administrators search for any account and set a temporary password, including for other administrators. Resets revoke existing sessions and require a new password at the next sign-in. Administration also provisions accounts, disables or re-enables accounts, manages who can create meetings and whether guests can join across the workspace, and shows recent audit events and service health.

## Meeting creation API

Create a key in **Settings → API keys** and save it when it appears. Send it as a bearer token to create a meeting link. Each key acts as its owner and requires their meeting creation permission. Revoke a key in Settings when it is no longer needed.

```sh
curl -X POST http://localhost:8787/api/v1/service/meetings \
  -H "Authorization: Bearer $CHARMEET_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"title":"Team sync","kind":"instant","startAt":null,"endAt":null,"timeZone":"UTC","allowGuests":false}'
```

The response contains the meeting ID, status, version, and shareable `link`. For scheduled meetings use `"kind":"scheduled"` with UTC ISO 8601 `startAt` and `endAt` values and an IANA `timeZone`. Keys cannot manage invitations or other accounts. Changing the owner's password, two-factor settings, or account policy invalidates their existing keys. The link opens the meeting page; live conferencing is still in development.

## Model Context Protocol (MCP)

Connect an AI assistant to your self-hosted CharMeet workspace. With your approval, it can find upcoming meetings, export calendar files, or create and manage meetings. Administrators can also delegate selected workspace operations, such as reading the audit log or changing who can create meetings.

The MCP server runs with the CharMeet API in Docker Compose and uses Streamable HTTP. Add `http://localhost:8787/mcp` to a compatible client on the same machine, then sign in through CharMeet in your browser. All permissions start unchecked. CharMeet checks both the approved permissions and your current account access on each request. You can disconnect a client under **Settings → MCP connections**.

For setup, client requirements, and the full list of tools, see the [MCP connection guide](docs/mcp.md).

## Develop and verify

For development outside the containers, use Node 24.7 or later in the Node 24 series and the pnpm version in `package.json`.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm design:validate
pnpm build
pnpm test
docker compose -p charmeet-verification up --build -d --wait
pnpm exec playwright install chromium
pnpm test:integration
docker compose -p charmeet-verification down
```

Use the dedicated verification project for the browser suite. Shut down another Compose project serving port 8787 first. The browser suite creates synthetic users and meetings in the verification database. It uses a synthetic capture stream to exercise the preview interface. The [conferencing proof](conferencing/proof/README.md) runs separately against pinned images.

Run `pnpm dev` for hot reload against the running local gateway. Open <http://127.0.0.1:5173>.

The CLI also provides `admin list`, `admin reset-password`, and `admin revoke-sessions`. Password-taking commands accept interactive entry or a private file via `--password-file`.

If an administrator has lost their authenticator and recovery codes, a server operator can run `docker compose exec api charmeet admin recover-mfa --username admin --confirm admin`. This revokes that administrator's sessions and recovery codes and clears two-factor authentication. The administrator can enable it again in Settings after signing in.

## Design and architecture

All implemented portal routes load the same bundled CharTaab light and dark tokens. The checked-in Specimen snapshot is checksum-validated during builds. See the [theme workflow](packages/specimen/README.md).

The [architecture and implementation specification](CharMeet_Product_Architecture_and_Implementation.md) describes release requirements. The [implementation status](docs/implementation-status.md) records the scope and verification of this development build.

## License

CharMeet’s original source code is licensed under the [Apache License, Version 2.0](LICENSE).

Bundled fonts are distributed under the SIL Open Font License 1.1. The font copyright and license files are included in [the portal’s fonts directory](apps/portal/public/fonts). Third-party libraries retain their own licenses. The portal build publishes those license notices at `/licenses/third-party.md`.

CharTaab branding and trademarks are governed separately. Public redistribution of the bundled Specimen design snapshot requires CharTaab’s permission. See [NOTICE](NOTICE) for attribution and asset terms.
