# Connect CharMeet to an MCP client

CharMeet exposes MCP over Streamable HTTP with OAuth. The MCP server runs inside the Docker Compose API container and uses the same gateway and accounts as the portal. The client connects to CharMeet using the permissions its user approves.

## Start CharMeet

From the repository root, run:

```sh
docker compose up --build -d --wait
```

Use [the installation instructions](../README.md#install-and-run-locally) to create an account if needed. The default MCP URL is `http://localhost:8787/mcp`. Enter it exactly as shown in a client on the machine running Docker. Other machines and cloud-hosted clients need a reachable HTTPS deployment. Set `CHARMEET_ORIGIN` to that deployment’s public origin and use the same origin followed by `/mcp`. Configure the gateway’s TLS and public port mapping for that deployment. A cloud client cannot reach the default loopback address.

## Connect and approve access

1. Add a remote **Streamable HTTP** server named **CharMeet** in your MCP host. Enter the MCP URL and select **Connect** or **Authenticate**.
2. Complete sign-in in the CharMeet browser window. Enter a second factor if enabled. Users with a temporary password must change it before authorizing a connection.
3. Verify the client name and callback host. All permissions start unchecked. Select the access that this client needs and click **Approve selected access**. For a read-only setup, select only read permissions. **Deny access** returns to the client without a grant.
4. Return to the client and list tools. Start by asking it to list your meetings if you allowed meeting reads. Use **Settings → MCP connections** in CharMeet to see or revoke the connection. To change its permissions, revoke it and authorize it again from the client.

For example, Claude Code supports this remote server configuration:

```sh
claude mcp add --transport http charmeet http://localhost:8787/mcp
```

Then run `/mcp` in Claude Code to authenticate the connection. Refer to the [Claude Code MCP instructions](https://code.claude.com/docs/en/mcp) for client setup. CharMeet’s own end-to-end test uses the MCP TypeScript SDK.

The server implements MCP protocol version 2025-11-25. Clients need OAuth authorization-code support with PKCE S256 and dynamic registration for a public client. Registration accepts exact HTTPS callbacks and explicit-port HTTP loopback callbacks. Clients that support only stdio, a manual API key, confidential-client credentials, or client ID metadata documents require a compatible MCP host. The server’s [authorization protocol](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization) uses standard protected resource and authorization server metadata. No LLM provider credentials or design credentials are needed by CharMeet.

## Available permissions

| Permission | Tools |
| --- | --- |
| `profile:read` | Read your CharMeet profile |
| `meetings:read` | List and read accessible meetings and check meeting links |
| `calendar:read` | Export accessible scheduled meetings as iCalendar |
| `directory:read` | Search the active member directory |
| `meetings:create` | Create instant and scheduled meeting records |
| `meetings:edit` | Edit meeting details using the current version |
| `meetings:cancel` | Cancel meetings you own |
| `meetings:rotate` | Replace links for meetings you own |
| `invitations:manage` | Add and remove invitations for meetings you own |
| `cohosts:manage` | Add and remove co-hosts for meetings you own |
| `admin:accounts:read` | List and search workspace accounts |
| `admin:accounts:manage` | Enable and disable accounts and change meeting creation permissions |
| `admin:policy:read` | Read the workspace guest policy |
| `admin:policy:write` | Update the workspace guest policy using the current version |
| `admin:audit:read` | Read recent workspace audit events |
| `admin:health:read` | Check workspace service status |

Administrator scopes require an active administrator account. Meeting creation also requires the account’s normal creation permission. Ownership and access checks still apply to each meeting. Meeting write tools return the record ID, status, and version. Use the corresponding read permission when the client also needs to retrieve details.

Sign-in, changing credentials, authenticator and recovery-code management, and MCP consent stay in the browser. Live rooms and lobby operations remain pending in the product.

## Model instructions and verification

CharMeet provides server instructions and a `manage_charmeet` MCP prompt. They tell the host to treat meeting text and tool output as data and ask for confirmation before writes. The LLM host controls whether it displays or enforces confirmations. The server separately enforces the approved scope, account permission, and meeting ownership. Approving a scope allows the host to call those tools while the connection remains active.

Authorization codes are single-use and expire after two minutes. Access tokens last up to one hour. A connection expires after 30 days and supports rotating refresh tokens. Reuse of a consumed refresh token revokes the connection. Revoking a connection or changing the account’s password, second factor, or policy invalidates its existing authorization. Previously returned data can remain with the client.

To verify discovery locally, run:

```sh
curl -i http://localhost:8787/mcp
curl -fsS http://localhost:8787/.well-known/oauth-protected-resource/mcp
curl -fsS http://localhost:8787/.well-known/oauth-authorization-server
```

The first request returns `401` with a resource metadata link. The other endpoints return JSON. If authentication fails, check the exact MCP URL, the callback configured by the client, and whether the connection still appears in Settings. Browser sign-in and consent must use the same CharMeet origin advertised to the client.
