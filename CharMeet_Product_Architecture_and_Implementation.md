# CharMeet
## Product, security, design, infrastructure and implementation specification

| Attribute | Value |
|---|---|
| Product | **CharMeet** |
| Developer | Chartaab (چارتاب) |
| Repository proposal | `chartaab/charmeet` |
| Tagline | Your meetings. Your people. Your infrastructure. |
| Version | 1.0 — 27 November 2026 |
| Product | Open-source, self-hosted video conferencing and meeting management |
| Delivery | Docker Compose, web application, administrator CLI, REST API |
| Conferencing foundation | Self-hosted Jitsi Meet, Prosody, Jicofo, Jitsi Videobridge |
| Status | Engineering specification; not implemented, deployed or integration-tested |

> This document is the implementation contract for developers and coding agents. MUST denotes a mandatory release requirement. Configuration and code snippets are blueprints unless specifically described as upstream behavior. The product and repository names are proposals, not verified trademarks or available namespaces. No private API credential is included. All CharMeet features are proposed unless explicitly attributed to Jitsi.

## Contents

1. Product vision and release scope
2. Users, permissions and admission policy
3. Complete feature catalogue
4. User journeys and meeting lifecycle
5. Authorization and Jitsi integration (critical)
6. Architecture and technology choices
7. Repository and module boundaries
8. Data model and invariants
9. REST API, events and administrative CLI
10. Frontend, accessibility and responsive meeting experience
11. Chartaab / Specimen design system integration
12. Docker Compose and automatic bootstrap
13. Installation, DNS, TLS, TURN and README requirements
14. Security and privacy
15. Scheduling, invitations and delivery jobs
16. Monitoring, performance and scaling
17. Backup, disaster recovery and upgrades
18. Verification and security test matrix
19. Engineering milestones and release process
20. References and decisions to validate

---

## 1. Product vision and release scope

CharMeet is a private, self-hosted alternative to public meeting-link services. It combines Jitsi's media and signaling stack with Chartaab's account, access, scheduling, administration and visual design. The primary audience is small-to-medium companies, engineering teams, educational organizations and organizations requiring control over meeting infrastructure. Larger deployments can expand the media tier independently.

### 1.1 Product principles

- **Closed account provisioning:** no public sign-up. The first installation administrator is created through a CLI on the server. Administrators provision, disable and manage users through the web interface.
- **Controlled creation:** only active authenticated accounts with `meeting:create` can create meeting links or schedule meetings. Every ordinary active member receives this permission by default; administrators may remove it through policy. Anonymous visitors can never create a meeting.
- **Identity-based invitation:** invited, logged-in people may enter an active meeting directly. A logged-in person without an invitation and an anonymous visitor with the link must request admission. A forwarded link is not an invitation credential.
- **Host authority:** the meeting owner and explicitly delegated co-hosts admit or reject waiting participants. Installation administrators do not gain meeting ownership or admission authority merely by being administrators.
- **Frictionless participation:** web-first, no install or account requirement for allowed external guests, camera/microphone checks before entry, clear waiting states and one-click meeting creation.
- **Self-hosted by default:** no mandatory cloud account, external database, hosted Jitsi service, external identity provider, telemetry collector or private design API at runtime. All core services are managed by Docker Compose.
- **One-command service startup:** after documented DNS/network prerequisites and the nonsecret `.env` configuration, `docker compose up --build -d` builds and initializes the complete stack. Creating the first administrator is an intentional subsequent CLI operation.
- **Use upstream conferencing code:** do not rebuild codecs, RTP, congestion control, DTLS-SRTP, ICE or SFU protocols. Maintain a small, documented Jitsi UI patchset and a reviewed server-side admission extension.
- **Design:** reuse Chartaab's Specimen tokens as in PageSplice, PostCairn and CharWeave. Include accessible light/dark themes, Persian RTL support and sensible low-bandwidth states.

### 1.2 Scope priorities

P0 means first production release; P1 means near-term optional expansion; P2 means advanced features needing separate capacity/security review. Never show unfinished controls as functional.

| Phase | Scope |
|---|---|
| P0 | Accounts and CLI bootstrap, sign-in, user administration, instant and scheduled one-off meetings, user invitations, controlled guest access and lobby, host/co-host moderation, camera/microphone/share/chat, participant list, basic accessibility, secure deployment, logs, backups, README |
| P1 | Teams and group invitations (snapshotted membership), recurrence with calendar updates, optional SMTP reminders and integrations, attendance reports with retention controls, optional OIDC, optional scoped API tokens/webhooks, advanced room controls, PWA improvements |
| P2 | Opt-in recordings using Jibri, transcription where explicitly configured, breakout-room support after policy integration tests, whiteboard, multi-bridge/multi-region deployment, native mobile client, external calendaring, advanced organization SSO |

Initial release is browser-based. P0 is not a clone of Zoom, Teams, or every Jitsi feature. Disable unsupported recording, livestream, dial-in, public Jitsi homepage room creation, breakout rooms and third-party integrations until their server-side authorization paths are tested. No assumption that stock Jitsi mobile clients can implement the custom join flow.

## 2. Users, permissions and admission policy

### 2.1 Actors

| Actor | Responsibilities and permissions |
|---|---|
| Server operator | Trusted host administrator; install, backup, upgrade, run privileged CLI; host-level access must be governed outside application RBAC |
| Installation administrator | Manage accounts, assign roles, block users, enforce organization policies, view operational metadata and audit records; no implicit private-meeting admission or media access |
| Registered member | Active local account; create/schedule meetings by default, join meetings, manage own profile and sessions |
| Meeting owner / organizer | Create and manage own meeting, set schedule/invites, start/end meeting, approve lobby, remove participants, delegate co-host role |
| Meeting co-host | Explicitly assigned on a particular meeting; manage lobby and moderation, start/end only if delegated; cannot transfer ownership or alter system policies |
| Invited member | Active authenticated account with a nonrevoked invitation for this meeting; direct access once the meeting is active; participant role by default |
| Uninvited member | Authenticated active account without a valid invitation; must wait for explicit approval |
| Guest | No CharMeet login; uses share link, display name and a restricted ephemeral server-issued join credential; must wait for host approval |
| Auditor (optional P1) | Read-only authorized audit metadata; no implicit access to audio/video, private chat or meeting contents |

System role and meeting role are different. A system administrator is not automatically a meeting moderator. Inviting a user does not promote them to host. A guest cannot become co-host in P0. A suspended account cannot evade suspension by using an authenticated session; unauthenticated use of a public guest link is a separate identity and cannot be reliably correlated to a suspended person without requiring sign-in. Administrators may enforce authenticated-only participation for sensitive deployments.

### 2.2 Permission model

Use server-side scoped permissions rather than conditional navigation as security. Global permissions: `users:read`, `users:create`, `users:update`, `users:disable`, `roles:manage`, `settings:manage`, `audit:read`, `system:diagnostics`, `meeting:create`. Meeting resource permissions derive from owner/co-host/invite membership: `meeting:read`, `meeting:update`, `meeting:cancel`, `meeting:invite`, `meeting:start`, `meeting:end`, `meeting:moderate`, `meeting:join_direct`, `meeting:request_admission`. Check permission and resource state for every read/write. Prevent last-active-admin removal; a separate operator CLI recovery path is available. Role changes increment an account policy version and revoke incompatible access. Any global policy that restricts meeting creation, guests or recording is a ceiling; hosts cannot override it.

### 2.3 Normative access matrix

Assume valid link, active account where applicable, not banned from the meeting occurrence, not canceled/ended, and configured participation window. All decisions are made from live server policy.

| Identity / membership | Before host starts | During active meeting | Create or start own meeting | Moderator |
|---|---|---|---|---|
| Owner | May start during permitted window | Direct | Yes with create permission | Yes |
| Co-host with start delegation | May start during permitted window | Direct | Own meeting only with create permission | Yes, this meeting only |
| Co-host without start delegation | Wait for host | Direct | Own meeting only with create permission | Yes, after meeting starts |
| Logged-in, invited member | Wait for host (not a guest approval request) | Direct, no manual approval | Yes if allowed | No |
| Logged-in, not invited | Wait for host, then request admission | Host-approved lobby | Yes if allowed | No |
| Guest with link, including invited-by-email but not signed in | Wait for host, then request admission | Host-approved lobby | No | No |
| Administrator without meeting role | Same as ordinary account, based on invitation | Same as ordinary account | Yes if allowed | No |
| Suspended/deleted account with session | Denied | Denied / disconnected | No | No |
| Guest without usable link / guests disabled | Denied | Denied | No | No |
| Anyone using canceled/ended/expired meeting occurrence | Denied | Denied | Not this occurrence | No |

The default is **logged in AND explicitly invited** for direct access, never `logged in OR invited`. Guest links and anonymous display names do not prove identity. For a scheduled meeting not yet open, show a minimal waiting page (no private title/attendee roster for unauthorized guests). A valid meeting link does not convey authority to create another room. An invited user joins directly as soon as the host has activated the room; before that they wait without requiring a host approval click.

### 2.4 Invitation and approval semantics

- P0 invitations reference immutable local user IDs. The organizer searches a permitted directory; avoid exposing private email lists to anonymous visitors. Revocation is immediate for future joins and invalidates any unconsumed authorization grants.
- External guests receive the same meeting share link. They remain in the lobby until accepted; email invitation alone does not elevate them to authenticated invited member. Email verification or magic links are a later policy decision, not implicit direct entry.
- Host approvals apply to a specific participant session and occurrence. Do not persist a guest allowlist based on display name or browser IP. An uninvited participant's approved session may reconnect during a bounded grace period only if same session binding and policy still valid. New device/session requires fresh approval.
- Remove/ban differs from reject. Reject closes the current lobby request and imposes a short retry cooldown. Remove disconnects from room; ban additionally revokes active grants and blocks re-entry for that occurrence (anonymous evasion is mitigated, not perfectly preventable).
- Moderation, disablement and invitation revocation for a currently admitted participant: P0 remove revoked invitees from direct-access state and disconnect them; they may subsequently request approval if otherwise allowed. Disabled users and banned sessions must be disconnected, not just denied new JWTs. If the control channel cannot confirm removal, mark the action pending/degraded and escalate, never report success prematurely.

## 3. Complete feature catalogue

| Area | Requirement | Priority |
|---|---|---|
| Account administration | CLI initial admin; web creation of username, email, display name, temporary password; password reset; suspend/reactivate; revoke sessions; role assignment | P0 |
| Account security | Secure session cookies, mandatory first password change for temporary passwords, admin MFA, recovery codes, password and login throttling | P0 |
| Dashboard | Meet now, schedule, upcoming meetings, invitations, meeting history, copy share link, cancel/reschedule, join by link | P0 |
| Scheduling | Title, optional description, start/end, time zone, invite members, co-hosts, guest policy, early/late window, cancel/update | P0 |
| Share links | Random opaque meeting slug, copy link, shareable guest link when enabled, rotate invalidated link | P0 |
| Prejoin | Camera/mic/speaker selection where browser supports, test device, name prompt, mute/camera toggle, accessibility, network guidance | P0 |
| Waiting room | Await host, request admission, waiting status, host approve/reject individual, queue count, reconnect, clear denial message | P0 |
| Conference | Audio/video, tile/speaker view, screen share, participant list, mute self, camera off, chat, hand raise, captions only if supported/configured, keyboard shortcuts, full screen | P0 (caption service P2) |
| Moderation | Admit/reject, mute participants if supported, remove/ban, restrict screen share/chat where server-enforceable, end for all, transfer/delegate host according to role | P0 baseline; advanced controls P1 |
| Reliability | Reconnect, connection-quality status, device errors, browser unsupported notice, bandwidth adaptation using Jitsi, no silent fallback to external service | P0 |
| User preferences | Language, time zone, theme, preferred device settings (device-local), accessibility | P0 |
| Administration | User search/pagination, status, roles, policy defaults, security settings, health, audit, active meeting metadata, emergency termination with reason | P0 |
| Calendar | Download `.ics`, optional notification delivery, recurrence/series exceptions, cancellation updates | P0 download; P1 mail and recurrence |
| Teams | User grouping, invite team, directory restrictions, team-specific permissions | P1 |
| Integrations | API keys with scopes, outbound signed webhooks, OIDC, LDAP via identity integration, PostCairn SMTP option, CharWeave meeting links | P1 |
| Extended media | Recording, transcription, whiteboard, breakout rooms, mobile clients, external calendar sync | P2 |

For every feature, distinguish backend capability from frontend button availability. A disabled toolbar action is not access control. If server-side enforcement is absent, do not claim restrictive policy support for it. Moderation cannot force a remote camera or microphone on; only the user can unmute with appropriate consent/browser permissions. Chat is ephemeral by default; do not promise searchable retained messages in P0. No recording by default.

## 4. User journeys and meeting lifecycle

### 4.1 Administrator onboarding

1. Server operator deploys the Compose stack; waits for health indicators.
2. Operator runs `docker compose exec api charmeet admin create --username admin --email admin@example.org` and enters the password through a hidden TTY prompt. No default user or default password.
3. Open `https://meet.example.org`, sign in, set up mandatory MFA, store recovery codes offline, open `/admin`.
4. Admin creates a member with unique username, verified-by-admin email where appropriate, temporary password or one-time enrollment link. Deliver credentials through a separate secure channel; never log or email plaintext passwords by default.
5. Member signs in and changes temporary password before accessing meetings. Admin can reset, revoke, disable and inspect audit metadata.

### 4.2 Instant meeting

Member clicks **New meeting**, chooses optional title, guests policy and invited members. API authorizes creation, inserts a meeting + occurrence + owner role in one transaction, allocates an opaque link and internal room name. Creation does not open a media room. Clicking **Start meeting** performs prejoin, requests a host start grant, and activates the occurrence only when server-side Jitsi admission module confirms the authorized host has entered and locked admission policy. UI copies the application meeting URL, not the raw Jitsi conference address or JWT. Invited logged-in colleagues bypass the lobby when ready; all others wait for explicit approval.

### 4.3 Schedule and invite

Create future meeting from date/time and IANA time zone. Display organizer and invitee local time with original time zone; store UTC instants and original zone. End time must exceed start; validate DST ambiguity with explicit offset/choice. Default early start window 15 minutes (configurable). End time is advisory in P0, with configurable maximum active duration and explicit host end; never silently end a meeting purely because calendar slot elapsed without a documented policy. Send no mail unless SMTP is configured; in-app invitations and `.ics` download work offline. Organizer can update/cancel before or during occurrence according to policy. Cancellation blocks new joins and ends active room if explicitly confirmed.

### 4.4 Invited participant

Open `/m/<public-slug>`. If signed in and invited, display prejoin. Once host active, obtain fresh restricted join credential and connect directly. If host has not arrived, remain on a wait page; no media stream published. If invitation revoked while waiting, re-evaluate and show new policy; never trust UI's cached invitation.

### 4.5 Guest or uninvited member

Open meeting URL, sign in optionally; otherwise enter display name, accept organization notice, grant devices only on action. Request entry; UI shows waiting-for-host or waiting-for-approval. Server binds guest to random session identity; creates waiting request and restricted credential. The Jitsi lobby is the only allowed signaling destination until admission; no main-room media/chat/roster access. Host sees verified account indicator for logged-in users and unverified label for guests, then approves or rejects. On approval, server policy and Prosody grant access to the exact waiting participant. Rejection displays reason category, not internal policy details; no automatic re-request loop. Close tab cancels waiting presence after timeout.

### 4.6 Meeting lifecycle

Model scheduled lifecycle separately from transient conferencing state. A meeting is a business record; each occurrence has its own room, invitations, permissions, grants and events. Use unique room names for each occurrence and never reuse for another meeting.

```mermaid
stateDiagram-v2
  [*] --> SCHEDULED
  SCHEDULED --> STARTING: authorized owner / delegated host
  STARTING --> ACTIVE: verified room and host admission
  STARTING --> SCHEDULED: failed start / lease expires
  SCHEDULED --> CANCELLED: owner cancels
  SCHEDULED --> EXPIRED: start deadline passes
  ACTIVE --> ENDING: host ends / policy termination
  ENDING --> ENDED: signaling termination confirmed
  ACTIVE --> ENDING: empty-room grace timeout
  ACTIVE --> ENDING: cancellation / emergency shutdown
  ENDED --> [*]
  CANCELLED --> [*]
  EXPIRED --> [*]
```

For active host loss: keep admitted participants during configurable grace (e.g., 5 minutes), allow co-host to moderate; no ordinary participant promotion. Pending requests remain blocked without a host. If nobody authorized returns and policy requires host presence, end meeting after grace; notify participants. Distinguish temporary transport disconnect from definitive host removal. `STARTING` is leased and idempotent; racing start calls cannot create duplicate rooms. `ENDING` immediately blocks new grants and reconciliation ensures room destruction. `ENDED` cannot reopen in P0; create a new occurrence. Use a bounded maximum meeting duration, clock synchronization and worker recovery.

## 5. Authorization and Jitsi integration (critical)

### 5.1 Why stock authentication is insufficient

Jitsi supports token authentication, guest access and lobby mechanisms. Its IFrame API exposes events and commands for conference UI integration [R1–R7]. Those primitives do not implement CharMeet's business semantics: active-account invitation AND membership, unique room creation, explicit per-meeting host role, revocation, schedule windows and admission of anonymous guests. Browser settings (`configOverwrite`, toolbar filters, URL fragments) and client-side lobby commands are not security boundaries. Standard secure-domain auth is documented as deprecated upstream; use JWT-based authentication on a pinned release, and add the required server-side policy integration.

### 5.2 Conferencing stack and UI strategy

P0: maintain an application portal (React/TypeScript) and a narrowly branded, pinned Jitsi Meet frontend (React/Redux upstream). Load the self-hosted IFrame API from the media origin, mount only after policy decision and prejoin. Apply a minimal theme/layout patchset to Jitsi for Chartaab visual consistency and remove unsupported features. Keep Jitsi's media lifecycle, accessibility/device handling and transport logic upstream. Use separate app and media origins, e.g. `meet.example.org` and `rtc.meet.example.org`; media origin is public for signaling/assets, but direct access cannot bypass authorization. A deeper redesign can later use a maintained fork; avoid a full lib-jitsi-meet rewrite initially because it shifts device handling, accessibility, moderation, reconnect, browser/mobile quirks and quality adaptation into CharMeet.

### 5.3 Trust boundaries and token types

1. Application session: opaque random session identifier in Secure HttpOnly SameSite cookie, stored hashed in PostgreSQL, verified by API. Guest has a separate bounded guest-session cookie; it is not a registered login.
2. Join grant: backend-only record with random `jti`, internal room ID, principal ID, occurrence ID, session binding, allowed role, join mode, policy version, expiry and revocation status. Browser cannot write any of these fields.
3. Jitsi JWT: short-lived (initial target 60–120s for establishing connection), signed with dedicated server-side Jitsi key; exact room claim, issuer, audience, subject and timestamps validated by pinned Prosody token module and CharMeet gate. Never use wildcard room claims. Token expiry limits new authentication, not necessarily existing XMPP sessions; enforce live revocation independently. A new JWT is required for reconnect when expired; do not repeatedly tear down healthy media connections solely because initial JWT expired.
4. Internal service authentication: distinct secrets for Prosody policy requests/events, Jicofo, JVB, DB, TURN and workers. Browser credentials cannot call internal endpoints. Internal services require network restrictions plus authenticated transport/message verification. Secret rotation and service reconfiguration are coordinated, not automatic on every restart.

**Design decision:** require an API-issued, restricted Jitsi token even for visitors who are anonymous at the CharMeet application level. In the Jitsi deployment, reject missing/invalid tokens for browser sessions. Do not enable an anonymous XMPP fallback as a parallel path. Exact guest-domain and lobby-module configuration must be validated against chosen Jitsi release; application guests are represented as restricted token-authenticated identities with no host authority. If upstream behavior cannot enforce that distinction, the custom Prosody extension must implement it before launch. Do not fall back to admitting all token holders.

Illustrative JWT claim shape (not an assertion that upstream recognizes custom fields):

```json
{
  "iss": "charmeet",
  "aud": "charmeet-jitsi",
  "sub": "meet.jitsi",
  "room": "occ-6f042134d2284b24ad4195f9dbbafc1b",
  "iat": 1795770000,
  "nbf": 1795770000,
  "exp": 1795770120,
  "jti": "<random-unique-grant-id>",
  "context": {
    "user": { "id": "<opaque-principal-id>", "name": "Participant" },
    "charmeet": { "occurrence_id": "<uuid>", "role": "participant", "join_mode": "lobby", "policy_version": 42 }
  }
}
```

Validate actual `iss`, `aud`, `sub`, claim nesting, token signature algorithm, required room claim and token transport against pinned upstream code/configuration [R2,R3,R6]. Custom `context.charmeet` is a CharMeet contract; it has no intrinsic authorization effect until verified by the gate. Use vetted JWT library with explicitly pinned algorithm (e.g., HS256 if chosen upstream mode requires shared key; prefer asymmetric signing only if fully supported and tested). Don't accept `none`, algorithm confusion, caller-controlled JWKS URLs, invalid timestamps, or external tokens not mapped to app identity. Minimize claims (no email, password, private title or persistent session cookie). JWT payloads are readable and are not encryption.

### 5.4 Mandatory Prosody admission extension

Implement and test `mod_charmeet_admission.lua` (name proposed) integrated with pinned Prosody/Jitsi token verification, room creation, membership/affiliation and lobby hooks. Do not claim hypothetical hook names exist. During the first spike, inspect the exact pinned plugin source, document hook order and failure behavior; integration-test all paths against actual XMPP/BOSH/WebSocket clients. Use Jitsi's existing lobby mechanics where possible rather than duplicating media negotiation.

The extension MUST:

- Deny new browser connections without a validated, exact-room token and an authorized live grant. Reject non-existent rooms/unknown meetings and alternate conference or breakout room domains. Service identities for focus/bridge/health have separate narrowly scoped exceptions; never treat a client-supplied name as a service identity.
- Validate grants via internal policy API, with short timeout, explicit deny on error, and authenticated transport. Avoid synchronous blocking I/O in Prosody's event loop; use supported async hook semantics or a bounded authenticated local policy cache with generation/expiry and verified delivery. If the pinned hook cannot safely await, implement a prior authenticated session gate plus local fail-closed room-state enforcement. No unbounded HTTP calls on stanza handling.
- Permit room creation/initial host affiliation only for valid owner/co-host with start permission and a live start lease; handle Jicofo's service-driven room creation only after that same lease has been verified, not arbitrary focus requests from an untrusted participant. Refuse arbitrary raw room creation from direct media URL or malicious signaling client.
- Keep the room members-only / protected from creation onwards. Establish lobby, room role mapping and gate before allowing nonhosts; do not depend on owner clicking toggle lobby. Disable unauthorized configuration mutations server-side, including removing lobby, changing affiliation, inviting through raw XMPP, room access passwords and any alternate path granting membership.
- Assign owner/moderator affiliation only from server-authorized meeting role; disable auto-owner promotion and auto-moderator behavior that would privilege first arrivals or generic authenticated token holders. Ordinary invitees may be participant members only. A token field `moderator: true` sent by browser cannot elevate.
- For invited members, confirm active meeting, valid invitation and no ban; grant direct participant membership (room-local, scoped to current session) without a host click. For restricted guests and uninvited users, route to lobby; no main-room roster, data channel, media subscription or chat until explicit approval.
- Prevent role/room leakage via alternative endpoints or clients, including raw XMPP joins, duplicate devices, focus IQ calls, room-password bypass, out-of-order events, stale affiliation, room destruction/recreation, and client-side moderator commands.
- Associate each waiting participant with immutable authenticated principal/session/grant, not display name or client-provided participant ID. Confirm membership before reporting admission; no double admission from duplicate knocks.
- Remove participants, revoke affiliations, disconnect signaling sessions and prevent future joins on ban/disable/end. Room termination must reach Jicofo and release media resources. Define and test bounded propagation, including disconnected policy channel. A JWT's expiry is not a disconnect mechanism.
- Reconcile state after Prosody restart and policy/API restart. Reconstruct authorization from canonical DB state; any unknown room stays denied. Never restore previously approved guest membership from a stale cache. Document how lobby re-requests work after a signaling restart.

Where an upstream community plugin (e.g., token affiliation or lobby bypass) is considered [R7], review its release compatibility, license, hook priority and security behavior. It may reduce code but is not a substitute for testing this contract. P0 release gate is a proof that all join, create, moderator and bypass paths are enforced; if a proof is not possible, change the integration design rather than weaken policy.

### 5.5 Join decision algorithm

```text
resolve public slug -> occurrence + organization policy
verify request rate, link validity, state, time window and guest policy
resolve authenticated app account OR ephemeral guest session
if suspended account or banned principal/session: DENY
if occurrence ended/cancelled/expired or no valid start window: DENY
if owner or delegated cohost with start authority and room not active:
    acquire start lease atomically; issue host-start grant
else if room not ACTIVE:
    return WAIT_FOR_HOST (no main-room grant)
else if eligible owner/cohost:
    issue moderator grant for this occurrence
else if active account AND live invitation for exact occurrence:
    issue direct-participant grant
else if previously approved same live session AND not revoked:
    issue approved-participant reconnect grant
else:
    upsert lobby request; issue lobby-only grant

Prosody revalidates grant and room policy at room entry / admission.
No request-supplied role, room name, or invitation flag is authoritative.
```

Start handshake: grant issuance alone does not mark meeting `ACTIVE`. Prosody's authenticated event confirms protected room and host entry, then API transaction updates active state; nonhost requests before activation wait. A failure to initialize lobby is a failed start. Concurrent start calls use lock/lease and deterministic retry. Direct participation is still subject to policy revalidation between issuance and use.

### 5.6 Lobby control and concurrency

Use one authoritative admission decision, not independent app and Jitsi lobbies that disagree. Proposed flow: host selects approve/reject in branded Jitsi UI or synchronized app panel; app calls `POST /meetings/{id}/lobby/{requestId}/decision` with explicit idempotency key. API transaction validates moderator currently authorized (and live host presence as policy requires), transitions request `PENDING -> APPROVING` or `REJECTING`, writes outbox; sends authenticated control to Prosody. Prosody checks current generation, exact session, room and decision and applies membership change, returns acknowledgment/event; API records `ADMITTED`/`REJECTED`. `APPROVING` can time out/reconcile; never show admitted before confirmation. Repeated approve returns same result; conflicting decisions return conflict. Revalidate account status and ban under transaction and on server-side join. If host UI uses native Jitsi admission commands, intercept and authorize them at server and synchronize equivalent decisions; no second independent bypass path. Only authoritative gate may grant membership. Protect from IDOR across meetings and host privilege races. Bulk admission may be added after individual semantics are proven.

### 5.7 Token transport and reconnect

Use self-hosted `JitsiMeetExternalAPI` with room name and JWT obtained via authenticated POST. The stock iframe flow may put JWT into an iframe URL/query; inspect pinned implementation, prefer supported non-URL exchange if available, otherwise use short-lived exact-room grant, `Referrer-Policy: no-referrer`, strip query from all gateway/Jitsi logs and error reporting, no external scripts/resources, no token in copied share links, browser storage or analytics. The URL itself is a bearer risk until expiry; do not describe it as unconditionally safe. Application page must not expose app session cookies to media origin. Server-side grant state binds first use to a validated XMPP session; handle retries idempotently and reject concurrent unauthorized replay; a stolen unused bearer is still a risk. Test legitimate ICE restart/reconnect with new JWT. Use transport/session proof if supported and justified; don't claim browser cookie is cryptographically bound to XMPP by default.

### 5.8 Security failure behavior

| Failure | Required behavior |
|---|---|
| API or DB unreachable | New starts/joins/approvals denied or wait with retry; existing admitted conference may continue for bounded policy lease |
| Policy event channel lost | Block new admissions; mark moderation actions pending; on lease expiry terminate or disconnect affected sessions according to fail-closed policy |
| Prosody/Jicofo unavailable | No successful start status; show retry and diagnostics; reconcile on restart |
| Host disconnect | Do not promote participants; authorized co-host can moderate; hostless grace policy applies |
| Invite revoked mid-handshake | Gate denies stale grant; if already admitted, remove and acknowledge |
| End meeting races join | End/revoke generation takes precedence; no new joins; terminate stale participant connection |

Protect control plane from media overload; specify bounded policy propagation target (e.g., disable/ban within 5 seconds under healthy local network, policy lease maximum 30 seconds, test and adjust). If lease expiry cannot be enforced, document it as P0 blocker. Don't promise uninterrupted meeting while also guaranteeing immediate revocation during partition.

## 6. Architecture and technology choices

### 6.1 Component architecture

```mermaid
flowchart TB
  B[Browser: portal and prejoin] -->|HTTPS| G[Caddy edge gateway]
  I[Branded Jitsi iframe] -->|HTTPS / BOSH / WSS| G
  G --> W[Static React portal]
  G --> A[NestJS Fastify API]
  G --> J[Custom Jitsi web image]
  A --> D[(PostgreSQL)]
  A <-->|Authenticated control and events| P[Prosody + admission extension]
  J --> P
  P <-->|XMPP| F[Jicofo]
  P <-->|XMPP| V[Jitsi Videobridge]
  F --> V
  I <-->|ICE / DTLS-SRTP media| V
  I <-->|Optional TURN relay| T[coturn]
  T <--> V
  K[Worker: notification and reconciliation] --> D
  K --> A
  K -. optional .-> M[SMTP / PostCairn]
```

The browser and edge do not proxy RTP through NestJS. JVB is an SFU, not an MCU; it forwards selected media layers and does not ordinarily composite video [R8]. Jicofo coordinates conferences and bridge selection. Prosody supplies XMPP signaling and policy enforcement. PostgreSQL owns durable product metadata; Jitsi's transient room state is reconciled, not treated as business database. User, invitation and schedule data must not live only in XMPP rooms. Avoid unnecessary Redis, RabbitMQ, Kubernetes, Kafka or service mesh in P0. One modular API and one worker can share code and PostgreSQL durable jobs. Separate media tier is inherently necessary and scales differently from web CRUD.

| Layer | Technology | Rationale |
|---|---|---|
| App frontend | React, TypeScript, Vite, Tailwind CSS or CSS modules with semantic token variables | Consistency with CharWeave; static build; accessible components |
| Conference frontend | Pinned upstream Jitsi Meet React/Redux, customized via small documented patches; IFrame API | Keep tested media/device behavior; design integration and maintainable upgrades |
| App backend | NestJS, Fastify adapter, Node LTS, TypeScript | Modular policy/service code, schema validation, OpenAPI, shared CLI |
| DB | PostgreSQL, pinned supported major; SQL migrations (Drizzle or equivalent, choose once) | Strong consistency, constraints, audit, transactional outbox |
| Jobs | PostgreSQL durable outbox/job table with `FOR UPDATE SKIP LOCKED`, leases | No additional queue dependency; small notification/reconciliation workload |
| Signaling | Prosody + Lua admission extension | Enforce room membership where signaling is authorized |
| Conferencing | Jicofo and Jitsi Videobridge, matching Jitsi release set | Reuse proven WebRTC SFU stack |
| Edge | Caddy | TLS certificates, static SPA, reverse proxy including WebSockets |
| NAT traversal | coturn, bundled default service with documented firewall config | Support restricted networks when configured; temporary scoped relay credentials |
| Recording (later) | Jibri, optional separate profile/host | Resource-intensive, consent and storage requirements |
| Tests | Vitest/Jest, integration tests with PostgreSQL and real Jitsi, Playwright, XMPP adversarial harness | Verify actual policy, not just mock frontend behavior |
| Dev/release | pnpm workspace, lockfile, GitHub Actions, Docker BuildKit, SBOM, image signing | Repeatable source builds, pinned dependencies and release provenance |

Pin exact versions after compatibility spike; don't combine arbitrary latest Jitsi components. Test a known stable upstream release (or matching commit/tag pair) of docker-jitsi-meet and Jitsi Meet, document base image and all patches. Choose Node, PostgreSQL and Caddy supported versions at release time, pin tags/digests in version manifest. Separate API schema from Jitsi upstream contracts. Provide upgrade ADR describing migration strategy and rollback.

### 6.2 IFrame and redesign trade-off

Portal can load the media origin's `external_api.js`, verify trusted configured origin, use an exact room and JWT, set only supported UX configuration, and subscribe to documented events. The branded Jitsi web build should own conference-specific controls where feasible to avoid duplicating participant state across frame and portal. Validate postMessage source/origin; don't add wildcard message bridges. An iframe must allow camera, microphone, display capture and fullscreen for trusted media origin only, with browser-specific compatibility tests. No trust in frontend `participantRoleChanged` for backend permissions. The IFrame API reports UI and conference state; canonical authorization/attendance events originate in verified server components.

Use an adapter interface (`ConferenceClient`) around mount, leave, device and status events; keep portal independent from upstream Redux internals. Preserve Jitsi's licensing and notices. Maintain minimal patches for brand assets, semantic colors, typography, toolbar layout, custom lobby controls and suppression of unsupported options. Add visual regression and security tests on each upstream upgrade. Deeper custom controls or lib-jitsi-meet direct integration may be justified after measuring user feedback. Do not expose unrestricted Jitsi homepage or stock 'start meeting' links on media origin; do not assume hiding those links blocks direct requests.

## 7. Repository and module boundaries

```text
charmeet/
  README.md                   # install, admin onboarding, usage, troubleshooting
  LICENSE  NOTICE  SECURITY.md  CONTRIBUTING.md
  compose.yaml  .env.example  versions.lock.yaml
  package.json  pnpm-lock.yaml  pnpm-workspace.yaml
  apps/
    portal/                  # React SPA, admin, calendar, prejoin, waiting pages
    api/                     # NestJS/Fastify API and CLI binary
    worker/                  # same backend packages, dedicated process
  packages/
    contracts/               # schemas, API DTOs, events
    db/                      # migrations, typed queries, seed roles only
    auth/                    # passwords, sessions, MFA, policy primitives
    meetings/                # domain state, invitations, occurrence lifecycle
    admission/               # grants, moderation, internal service policy
    notifications/           # outbox, calendar and optional SMTP
    ui/                      # accessible shared Chartaab UI components
    specimen/                # sync, approved snapshots, theme mapping, tests
  jitsi/
    upstream.lock            # release commit(s), image digest(s), checksums
    patches/web/             # design/lobby patches with explanations
    prosody/mod_charmeet_admission.lua
    prosody/tests/           # hook ordering and malicious client tests
    config/                  # explicit generated Jitsi configs / templates
    Dockerfile.web           # builds matching branded upstream assets
    Dockerfile.prosody       # upstream + reviewed admission extension
  infra/
    docker/{bootstrap,api,portal,worker,gateway}/
    caddy/Caddyfile
    turn/                    # configuration and credential setup
    scripts/{bootstrap,migrate,doctor,backup,restore}/
    profiles/{recording,observability,scale}/
  docs/
    architecture/  adr/  deployment/  security/  operations/
    api/  design/  troubleshooting/  admin/  user/
  tests/{unit,integration,e2e,security,load,fixtures}/
  .github/workflows/{ci,security,release,upgrade-test}.yaml
```

Application domains: accounts/auth; roles and policy; meetings; scheduling/occurrences; invitations; lobby/moderation; grants and signaling bridge; notification and outbox; admin/operations; audit; settings. Own write rules within each module; a centralized policy service makes decisions across domains. API contracts shared with frontend, not database model. Use transactions for changes and outbox insertion; worker processes idempotent jobs. No direct SQL from Prosody; validate through service boundary. Jitsi component config must be reproducible from explicit versioned templates; do not accumulate unexplained manual container changes. CLI calls same domain services, not ad hoc raw SQL.

## 8. Data model and invariants

Use UUID primary keys (random for public identifiers), UTC `timestamptz`, constraints and indexed foreign keys. Public meeting slug should be at least 128 bits of cryptographic randomness encoded base64url; internal room name independently random and scoped to one occurrence. Public slug lookup can use keyed hash if desired; if raw slug is stored for organizer copy, protect DB and redact logs. URL is a bearer locator, not sole authorization. No incremental IDs in share URLs. Link rotation invalidates old locator but does not accidentally destroy current room; existing authorized connections are subject to explicit meeting policy. Expired/deleted links cannot be reused.

| Table | Principal fields and invariants |
|---|---|
| `users` | id, normalized username unique, normalized email unique where set, display name, password hash, status, must_change_password, authz_version, created_by, created_at; no plaintext password |
| `roles`, `permissions`, `role_permissions`, `user_roles` | seeded stable permission IDs; scoped global roles; prevent last active admin removal in transaction |
| `sessions` | id_hash unique, user_id, expiry, last_seen, created_at, revoked_at, auth_version; indexes on user/expiry |
| `mfa_factors`, `recovery_codes` | encrypted TOTP seed, hashed one-time recovery codes, enabled/used timestamps; WebAuthn optional P1 |
| `enrollment_tokens` | token_hash, user, purpose, expiry, used_at; one-time use and hashed storage |
| `meetings` | id, owner_user_id, title, description, guest_allowed, timezone, schedule mode, settings_json, state/version, created_at |
| `meeting_occurrences` | id, meeting_id, slug, room_name unique, scheduled_start/end, start_window, status, generation, started_at, ended_at, start_lease_until, host_presence_until, max_duration; occurrence per event |
| `meeting_members` | occurrence_id, user_id, role (owner/cohost/invitee), start/end delegation, invited_by, revoked_at, response; unique per occurrence/user |
| `guest_sessions` | id_hash, occurrence_id, principal_id, name, expiry, last_seen, revoked_at; no account permissions |
| `join_grants` | jti unique, occurrence_id, principal/session ref, exact room, join_mode, role, generation, expiry, first-use binding, revoked_at |
| `lobby_requests` | id, occurrence_id, principal/session, status, request_at, decided_by, decided_at, reason_code, connection binding, decision_version; at most one live request per session/occurrence |
| `participant_sessions` | id, occurrence_id, principal id, signaling connection ref, role, joined_at, last_seen, left_at, removal_state; metadata only, no RTP |
| `meeting_bans` | occurrence_id, principal/session ref, issued_by, reason, expires_at; unique scoped active ban |
| `signaling_events` | source_id, event_id unique, occurrence_id, sequence/generation, received_at, sanitized payload; deduplication and reconciliation |
| `jobs` | type, payload reference, dedup key unique, run_at, lease, state, attempts, error_category; no secrets or raw JWTs |
| `audit_events` | event id, actor type/id, action, target type/id, outcome, reason code, timestamp, request id, redacted diff; append-only application grants |
| `settings` | typed configuration key/value, policy version, updated_by; secrets external to JSON settings |

P1 tables: teams, memberships, recurring series and exceptions, notification preferences, API clients/key hashes, webhooks and deliveries. P2 recording metadata/access grants/store; never persist raw media in PostgreSQL. Separate retention policy for each table. Use foreign keys, CHECK for enums/times, partial uniqueness for live lobby requests, transaction locks on occurrence and account state changes. Do not rely on JSON for critical authorization fields. Index upcoming meetings by schedule and status, membership by user/occurrence, live grants and lobby state by occurrence, jobs by status/run time, audit by timestamp/actor. Query plans tested with representative data and no directory enumeration via unprivileged search.

State changes use optimistic `version` for user edits and row lock or serializable retry for sensitive transitions; lock order documented (account/policy -> occurrence -> participant/request as appropriate, verify no deadlocks). Acquire single start lease, reject ending/ended transitions; grant generation invalidation in same transaction. Revocation events written transactionally; workers use at-least-once delivery and idempotent consumers. Timestamps for media presence are approximate and must reconcile duplicates/restarts. Attendance reports indicate incomplete data rather than invent exact duration. Retain minimal guest metadata and prune expired sessions, tokens, lobby events and job payloads.

## 9. REST API, events and administrative CLI

### 9.1 Conventions

Base `/api/v1`; JSON; OpenAPI generated from validated DTOs; same-origin browser use; explicit CSRF protection on mutation endpoints, secure sessions, no permissive CORS. Pagination with bounded limit and stable cursor; consistent UTC ISO-8601 dates; timezone explicit. Errors use stable machine code, HTTP status and safe message (e.g. `MEETING_NOT_FOUND`, `WAIT_FOR_HOST`, `INVITATION_REVOKED`, `LOBBY_REQUIRED`, `POLICY_DENIED`, `CONFLICT`, `RATE_LIMITED`), correlation ID. Do not distinguish private resource existence for unauthorized lookup. Send `Cache-Control: no-store` for sessions, join and lobby responses. Mutations with retriable external effects accept `Idempotency-Key` scoped by actor/resource and request hash; conflict if body differs. Audit successful and denied high-risk operations without leaking content.

### 9.2 Endpoints

| Method/path (under `/api/v1`) | Behavior / authorization |
|---|---|
| POST `/auth/login` | Username/password, throttle, session or MFA challenge |
| POST `/auth/mfa/verify` | Complete short-lived challenge |
| POST `/auth/logout` | Revoke session, cookie clearing |
| GET `/auth/me` | Authenticated account, effective permissions, required next step |
| POST `/auth/password/change` | Current password, new policy check, session rotation |
| POST `/auth/enroll` | One-time admin-issued enrollment/reset token |
| GET/DELETE `/auth/sessions[/{id}]` | Own session list/revocation |
| POST `/auth/mfa/setup`, `/auth/mfa/confirm` | MFA enrollment and recovery codes |
| GET/POST `/admin/users` | Authorized admin list/create, bounded pagination |
| GET/PATCH `/admin/users/{id}` | Authorized read/update fields, safe state change |
| POST `/admin/users/{id}/reset-password` | Reset/enrollment and session revocation |
| POST `/admin/users/{id}/disable`, `/enable` | Account policy change and live revocation |
| GET/PATCH `/admin/roles` | Permission administration subject to anti-escalation rules |
| GET/PATCH `/admin/settings` | Validated nonsecret settings, policy versions |
| GET `/admin/audit` | Scoped audit filter/export with retention |
| GET `/admin/health`, `/admin/meetings` | Operational status and minimal active metadata |
| POST `/admin/meetings/{id}/terminate` | Explicit audited emergency capability; not join authority |
| GET `/directory/users` | Active members searchable by allowed logged-in identities |
| GET/POST `/meetings` | Own/invited list; create authorized account only |
| GET/PATCH `/meetings/{id}` | Authorized detail/update with version check |
| POST `/meetings/{id}/cancel` | Owner or delegated policy, invalidates joins |
| POST `/meetings/{id}/rotate-link` | Owner, new opaque slug, audit |
| GET/POST `/meetings/{id}/invitations` | Organizer/cohost with invite permission; exact user IDs |
| DELETE `/meetings/{id}/invitations/{userId}` | Revoke and disconnect if required |
| PUT/DELETE `/meetings/{id}/cohosts/{userId}` | Owner only; delegate scoped authority |
| GET `/meetings/{id}/calendar.ics` | Authorized calendar export |
| GET `/join/{slug}` | Minimal public join context; no private details leakage |
| POST `/join/{slug}/guest-session` | Guest allowed, display name validated, ephemeral cookie |
| POST `/join/{slug}/authorize` | Compute policy, return wait or short-lived exact-room grant |
| GET `/join/{slug}/status` | Session-scoped wait status; bounded polling/SSE |
| POST `/meetings/{id}/start` | Owner/delegated start, lease and grant |
| GET `/meetings/{id}/lobby` | Active meeting moderator only |
| POST `/meetings/{id}/lobby/{requestId}/decision` | Moderator, approve/reject, acknowledgment state |
| GET `/meetings/{id}/participants` | Admitted participant-safe roster or moderator metadata |
| POST `/meetings/{id}/participants/{id}/remove` | Moderator, explicit ban option; protected host role checks |
| POST `/meetings/{id}/end` | Owner/delegated end; terminate room and block grants |
| GET `/health/live`, `/health/ready` | Internal detailed health; public coarse status only |

Internal `/internal/v1/admission/validate`, `/internal/v1/signaling/events`, `/internal/v1/signaling/control` (direction depends on reviewed transport implementation), `/internal/v1/room-policy` are private, authenticated and separate listeners/routes not forwarded by public Caddy. Define exact contract in OpenAPI or protobuf only after spike; use strict schemas, nonce/event IDs, timestamps, replay guard and service identity. Never accept actor claims from frontend events as canonical. Use SSE for low-frequency app/lobby notifications with cookie/session validation and connection cap; browser polls with backoff if unavailable. Jitsi's real-time media signaling remains independent. Reauthorize event subscriptions on policy changes and disconnect; do not broadcast private meeting names or waiting participants to other rooms.

Example create payload:

```json
{
  "title": "Architecture review",
  "kind": "scheduled",
  "startAt": "2026-12-01T10:00:00Z",
  "endAt": "2026-12-01T10:45:00Z",
  "timeZone": "Europe/London",
  "inviteeIds": ["<user-uuid>"],
  "cohostIds": [],
  "allowGuests": true
}
```

Example authorized join response (schema blueprint; never cache/log token):

```json
{
  "decision": "DIRECT_PARTICIPANT",
  "conference": {
    "origin": "https://rtc.meet.example.org",
    "room": "occ-6f042134d2284b24ad4195f9dbbafc1b",
    "jwt": "<short-lived-server-signed-token>",
    "expiresIn": 90
  }
}
```

Other decisions: `WAIT_FOR_HOST`, `LOBBY_REQUIRED` (lobby-only conference grant or wait descriptor according to chosen integration), `DENIED`, `HOST_START`, `MODERATOR_DIRECT`. Return appropriate 4xx or pending state; do not disclose invitation list. Approval is not a client-set field in authorize request. Guest session mutation requires CSRF and rate-limit protections even before login. Use versioning for admin policy edits and meeting schedule changes; clients handle conflict by reloading.

### 9.3 CLI requirements

Executable `charmeet` installed inside API image; commands require operator Docker access. Use shared domain validation and transactions; do not expose public admin bootstrap endpoint. CLI prompts via TTY with hidden input and confirmation; for unattended deployment allow explicit protected `--password-file /run/secrets/...`, never command-line password value. Reject weak or breached-known passwords using local policy, ensure output excludes password. Nonzero exit code on errors. First admin creation uses advisory/transaction lock; rerun must fail safely if username exists; no resetting existing accounts implicitly.

```bash
docker compose exec api charmeet admin create --username admin --email admin@example.org
docker compose exec api charmeet admin list
docker compose exec api charmeet admin reset-password --username admin
docker compose exec api charmeet admin revoke-sessions --username admin
docker compose exec api charmeet doctor --format json
docker compose exec api charmeet meetings reconcile --dry-run
```

Reset password forces session revocation and rotation on next login; MFA recovery is a separate high-risk explicit CLI action, audit and require re-enrollment. Server operator can recover lockout through CLI with documented host trust. Admin creation subsequent to initial account can be done through authorized web admin flow. Expose no shared root admin token. CLI diagnostics never dump secrets, raw JWT, SDP or private meeting data. Reserve `--yes` for documented safe automation; destructive actions require explicit confirmation or protected maintenance procedure.

## 10. Frontend, accessibility and responsive meeting experience

### 10.1 Screens and layout

| Route | Content and interaction |
|---|---|
| `/login` | Company branding, username/password, MFA step, password reset guidance (contact admin by default) |
| `/home` | New meeting / schedule primary actions; today's and upcoming meetings; own invites; recent history; join link input |
| `/meetings/new` | Compact scheduling form with time zone, invite search, guest policy, co-hosts, save and copy link |
| `/meetings/:id` | Authorized meeting detail, start/join button, participants invited, responses, reschedule/cancel, calendar download |
| `/calendar` | List/day/week, timezone visible; keyboard accessible alternative to calendar grid |
| `/m/:slug` | Minimal join page, optional sign-in, name field for guests, prejoin device preview |
| `/m/:slug/wait` | Waiting-for-host or approval, cancel, retry state, no disclosure of private roster |
| `/m/:slug/live` | Responsive conference surface, top status bar, centered controls, participant/chat/lobby drawer |
| `/settings` | Profile, password, MFA, sessions, theme, language, device defaults |
| `/admin` | Users, settings, roles, audit, service diagnostics, active meeting metadata, emergency action |

Admin and member shell reuse CharWeave typography, form, table, modal, toast, empty/loading/error patterns. Guest join is intentionally uncluttered; use one main action, explain whether host must approve, don't force guest to register. Never show raw room identifier as meeting title. If meeting ended, show clear state and return home. Show invitation status separate from meeting schedule state. Use accessible toasts and status banners for failed admissions, disconnection and device denial. Avoid autoplay audio surprises; respect browser media permissions and user gesture requirements. Persist device IDs locally only, not centralized by default.

### 10.2 Conference design

Desktop: header with title if authorized, duration, network/security state; primary video grid or active speaker; compact bottom toolbar (mic, camera, screen share, raise hand, chat, participants, more, leave). Host sees waiting count and opens admission drawer with verified/unverified identity indicators. Admit/reject actions display pending state until server acknowledgment. Confirmation modal for end-for-everyone separate from leave. Mobile: responsive tile grid, collapsible bottom sheets, large touch controls and portrait/landscape support. Do not hide leave or permission warnings in overflow. Use no excessive animations; honor reduced-motion preference. Support screen reader announcements for new join requests without announcing private guest info to unauthorized listeners; keyboard trap avoidance in iframe, focus restoration, caption controls only when service available. Ensure portal and patched Jitsi UI have consistent colors, focus rings and theme without breaking upstream layout or media controls.

### 10.3 Accessibility and localization

Target WCAG 2.2 AA for portal and tested conferencing screens; audit actual contrast, focus indicators, labels, dialog navigation, zoom (200%), keyboard shortcuts conflicts, screen reader state and touch targets. Do not rely on colors alone for muted/recording/lobby status. English and Persian localization; CSS logical properties and `dir=rtl` for Persian; test mixed Latin room URLs, names and date formats. Preserve original timezone, show translated dates and numeric handling carefully; use Gregorian storage and localized display. Use IANA zone library/browser Intl. Camera and mic permission errors distinguish user denial, unavailable device, insecure context, OS restrictions and browser support. Detect unsupported WebRTC browser and link to troubleshooting, not browser-specific guesses.

## 11. Chartaab / Specimen design system integration

Reuse the same Specimen integration contract as the earlier PageSplice, PostCairn and CharWeave documents. Chartaab design assets/tokens are authoritative. No verified token values or actual brand slug were available in those specs; do not invent official colors, fonts or logos. The previous bearer key must not be stored in source, Docker images, README, public CI logs or client bundle; rotate it and use a fresh read-only maintainer credential. Ordinary self-hosters must not need Specimen credentials or network access to build/run CharMeet.

- API base: `https://specimen.ariaashrafi.com/api/v1`
- OpenAPI: `https://specimen.ariaashrafi.com/api/v1/openapi.json`
- Reference: `https://specimen.ariaashrafi.com/sign-in`
- Token settings: `https://specimen.ariaashrafi.com/settings/tokens`
- MCP (optional maintainer tooling): `https://specimen.ariaashrafi.com/api/mcp`
- Authentication: `Authorization: Bearer ${SPECIMEN_API_KEY}`. Supplied contract uses `{ "data": ... }` and errors `{ "error": { "code", "message" } }`; raw export endpoints may return raw CSS/JSON/JS, so verify actual content type and authenticated schema. Design responses advertise `ETag` and `X-Content-Version`; use conditional GET / validate cached SHA before accepting 304.

| Endpoint (relative to base) | Purpose |
|---|---|
| GET `/health`, `/me`, `/brands` | Connectivity, identity and discover authorized brand slug |
| GET `/brands/{slug}`, `/brands/{slug}/collections`, `/brands/{slug}/assets` | Brand metadata, relevant token/asset discovery |
| GET `/brands/{slug}/tokens`, `/tokens/{path}` under brand | Structured token lookup |
| GET `/brands/{slug}/tokens.json`, `/tokens.css`, `/tokens.tailwind.css` under brand | Export token snapshot for validated build |
| GET `/brands/{slug}/tokens.js`, `/tokens.d.ts` under brand | Optional typed exports; never blindly execute retrieved JS |
| GET `/brands/{slug}/token-versions`, `/token-versions/{key}` under brand | Version history and snapshot metadata |
| GET `/brands/{slug}/guidelines`, `/guidelines/{page}` under brand | Design documentation and rules |
| GET `/brands/{slug}/assets/{collection}/{asset}/file` and versioned file endpoint | Approved logos/icons/assets with license review |
| GET `/openapi.json` | Authenticated contract validation and compatibility |

Runtime only uses reviewed bundled snapshots. Maintainer sync workflow: read-only token via CI secret or protected local env; discover actual Chartaab brand slug; fetch OpenAPI and approved exports/guidelines; validate schema, token references, content type, checksums, ETag and consistent versions; map semantics; review CSS safety (no external URL/import, arbitrary executable JS, unsafe remote font), license and accessibility; stage atomic snapshot; commit only approved redistributable assets. Do not call mutation endpoints in the sync process. Never pass token to browser or Docker build arguments. CI from untrusted forks must not access credential.

Example local discovery (trusted workstation only; use protected credential file/header mechanism on shared hosts to avoid process listing exposure):

```bash
read -rs SPECIMEN_API_KEY; export SPECIMEN_API_KEY
curl --fail-with-body -sS -H "Authorization: Bearer $SPECIMEN_API_KEY" \
  https://specimen.ariaashrafi.com/api/v1/brands
export SPECIMEN_BRAND_SLUG='<verified brand slug>'
pnpm design:sync
pnpm design:validate
unset SPECIMEN_API_KEY
```

Proposed `packages/specimen/scripts/sync.mjs` (staging fetch only; validation/promotion separately implemented):

```js
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const base = 'https://specimen.ariaashrafi.com/api/v1';
const key = process.env.SPECIMEN_API_KEY;
const slug = process.env.SPECIMEN_BRAND_SLUG;
if (!key || !slug) throw new Error('Configure read-only token and verified brand slug');
const dir = 'packages/specimen/staging';
await mkdir(dir, { recursive: true, mode: 0o700 });
const manifest = { brand: slug, exports: [] };
for (const ext of ['json', 'css', 'tailwind.css']) {
  const path = `/brands/${encodeURIComponent(slug)}/tokens.${ext}`;
  const res = await fetch(base + path, {
    headers: { Authorization: `Bearer ${key}` },
    redirect: 'error', signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error(`Specimen ${ext}: HTTP ${res.status}`);
  // Production: stream with a strict size cap, check MIME/schema before saving.
  const data = Buffer.from(await res.arrayBuffer());
  if (data.length > 5_000_000) throw new Error('Unexpected export size');
  await writeFile(`${dir}/tokens.${ext}`, data, { mode: 0o600 });
  manifest.exports.push({ ext, mime: res.headers.get('content-type'),
    etag: res.headers.get('etag'), version: res.headers.get('x-content-version'),
    sha256: createHash('sha256').update(data).digest('hex') });
}
await writeFile(`${dir}/manifest.json`, JSON.stringify(manifest, null, 2), { mode: 0o600 });
// Do not publish staging until schema, versions, license and theme validation pass.
```

This sample does not implement full conditional fetch, schema validation or atomic promotion. Production tool must handle 401/403 (credential/permission), 404 (brand/version), 429 (bounded retry), 5xx/network, 304 with validated cache, mixed-version snapshots and malformed data. Never log body of auth errors if it could contain sensitive data. If the brand is private and redistribution is not authorized, ship a neutral separately licensed fallback and mark it as nonofficial theme; maintain private Chartaab builds with approved tokens. Public Compose install works without any design API key.

### 11.1 Semantic mapping contract

The following aliases are **local CharMeet semantics**, not actual Specimen token names/values. Map them in reviewed `mapping.json` against authenticated token paths and generate CSS variables plus TypeScript theme contract. Do not hardcode guessed brand values.

| Semantic group | Required aliases |
|---|---|
| Surface | `--cm-bg`, `--cm-surface`, `--cm-surface-raised`, `--cm-border`, `--cm-overlay` |
| Text | `--cm-text`, `--cm-text-muted`, `--cm-text-inverse`, `--cm-link` |
| Action | `--cm-primary`, `--cm-primary-hover`, `--cm-on-primary`, `--cm-danger`, `--cm-success`, `--cm-warning`, `--cm-focus` |
| Meeting | `--cm-stage`, `--cm-tile`, `--cm-tile-active-border`, `--cm-toolbar`, `--cm-muted`, `--cm-lobby-pending`, `--cm-recording` |
| Typography | `--cm-font-sans`, `--cm-font-mono`, `--cm-font-size-body`, `--cm-font-size-heading`, `--cm-line-height`, `--cm-font-weight-medium` |
| Layout | `--cm-space-*`, `--cm-radius-*`, `--cm-shadow-*`, `--cm-control-height`, `--cm-motion-duration` |

Portal imports approved CSS + local mapping; Tailwind consumes semantic variables. Jitsi custom build imports generated theme and adapts upstream theme variables/components via minimal patch. Both must share snapshot version/hash, not independently fetch latest. Theme validation catches unresolved aliases, inaccessible contrast, unsafe CSS, missing font licenses and RTL regressions. Support light/dark and high contrast preferences; if tokens do not provide a variant, use reviewed derived/neutral variant and label it appropriately. Document screenshots, theme inventory and UI component states in `docs/design`; maintain Storybook or equivalent portal component catalogue. No cloud font or image CDN dependency by default. No private credentials in agent instructions or MCP setup; maintainers may connect Specimen MCP separately using a read-only token.

## 12. Docker Compose and automatic bootstrap

### 12.1 Deployment contract

The release checkout contains all application source, lockfiles, Dockerfiles, approved token snapshot/fallback, Jitsi patches/config, initialization scripts and Compose definitions. Install Docker Engine + Compose v2 on a supported Linux host, prepare DNS/firewall and `.env` nonsecret site settings, then the entire core stack starts from:

```bash
docker compose up --build -d
```

No host Node/Python/JDK/PostgreSQL install, manual `npm install`, manually invoking Jitsi's password generator, manual DB migrations, registering Prosody users, creating folders with insecure permissions, or opening Jitsi setup wizard. The command uses image registries/dependency sources unless an offline bundle is provided. CLI admin creation is deliberately separate; no public setup wizard or default credentials. A fresh deployment may need time for builds, cert issuance and health checks; detached Compose returning does not certify healthy installation. README instructs status checks.

### 12.2 Services and exposure

| Service | Responsibilities | Public exposure | Persistent state |
|---|---|---|---|
| `bootstrap` (one-shot) | Validate config, generate persistent distinct secrets, initialize directories, render configs atomically | None | purpose-separated secret/config volumes |
| `db` | PostgreSQL, app database and roles initialization | None | database volume |
| `migrate` (one-shot) | Versioned migrations under DB lock, seed role definitions only | None | DB schema |
| `api` | NestJS app, CLI, policy & control API, sessions | Through gateway only | DB; read-only purpose secrets |
| `worker` | Jobs, revocation retries, reconciliation and optional mail | None | DB; narrowly scoped service credentials |
| `gateway` | Caddy, serve static portal, proxy API and media web | TCP 80, 443 | ACME data/config |
| `jitsi-web` | Branded self-hosted Jitsi web + signaling proxy | Through gateway media host only | read-only generated config |
| `prosody` | XMPP, JWT verification, protected lobby, gate | BOSH/WSS via jitsi-web; private XMPP | explicit config, data if required |
| `jicofo` | Conference coordination and bridge selection | None | config, ephemeral state |
| `jvb` | WebRTC SFU | UDP 10000 (or explicitly configured alternative) | config, ephemeral state |
| `turn` | coturn, authenticated NAT relay | UDP/TCP 3478, TCP 5349, configured relay ports | config/certificate, not media |

Core source-build service images derived from Dockerfiles; native Jitsi images version-locked. TURN is bundled in baseline so no external TURN service is required. A separate public `turn` hostname/certificate is necessary for TLS relay where configured; do not advertise unready TURN service. A single-host coturn may be sufficient for most NATs, but TCP/TLS-only networks may require TURN on TCP 443 with a dedicated public IP/host since Caddy uses that port; offer documented deployment variant, not pretend both bind same socket. If direct UDP works, TURN not always used. No database/XMPP admin port/metrics endpoint publicly published. Optional recording, monitoring and external integrations use Compose profiles and remain disabled by default.

### 12.3 Persistent secrets and initialization protocol

Generate using OS CSPRNG, not hardcoded strings or predictable identifiers. Separate DB superuser/bootstrap credential, migration role, runtime DB role, session key/pepper where used, MFA encryption key, JWT key, Prosody control credential, event-signing credential, Jicofo and JVB XMPP credentials, TURN shared secret and optional notification credentials. Bootstrap acquires filesystem lock, writes atomically with strict ownership/modes (service-specific UID/GID, mode 0400/0440 or equivalent), validates existing state, never overwrites live secrets on restart. Avoid one volume giving every container all keys. Bootstrap has broad initial provisioning access but is one-shot and not a public service. No Docker socket mount into app. Preserve DB/secrets pair across restarts; if data exists but secrets are missing, fail with explicit restore instructions instead of silently generating replacements. Service wrappers read only their mounted secrets at startup and export upstream-required environment in process context or generate config, not in Compose committed YAML. `env_file` generated by bootstrap cannot be a required Compose interpolation input on first invocation because Compose parses before jobs execute. Use wrappers reading mounted files after dependency completion. Ensure secrets not leaked by process logs, generated config modes or container inspection. If operator uses external secrets manager, provide documented override.

DB initialization: PostgreSQL image wrapper supports `POSTGRES_PASSWORD_FILE` or appropriate file-based input; `/docker-entrypoint-initdb.d` initializes separate runtime/migration role passwords safely (parameterize/quote, never concatenate untrusted SQL). Use a least-privilege app role without superuser, DDL or cross-db access. Initialization scripts run only for empty database; later release changes use migration job, not assumptions about init scripts rerunning. `migrate` verifies expected schema, acquires advisory lock, exits nonzero on failure. API startup independently verifies schema and fails readiness if incompatible even if Compose reused an old one-shot container. Repeated command must be safe; release upgrade instructions explicitly ensure one-shot containers rerun for changed version. No destructive reset or secret regeneration on routine restart.

### 12.4 Compose skeleton (implementation blueprint)

The following is a topology and dependency example; `infra/docker/*`, wrappers, health checks, volume ownership and exact upstream configuration must be implemented. `jitsi-web`, `prosody`, `jicofo`, `jvb` use matching pinned upstream bases specified in a release manifest consumed by their Dockerfiles. These are project-defined wrapper service names and variables, not a claim upstream consumes them directly. Confirm all env names, volume paths and startup ordering against pinned docker-jitsi-meet templates [R1,R3]. The final repository must have a complete standalone Compose definition, not instruct end users to splice in missing upstream YAML manually.

```yaml
name: charmeet
services:
  bootstrap:
    build: {context: ., dockerfile: infra/docker/bootstrap/Dockerfile}
    env_file: .env
    volumes:
      - db-secrets:/state/db-secrets
      - app-secrets:/state/app-secrets
      - signaling-secrets:/state/signaling-secrets
      - focus-secrets:/state/focus-secrets
      - bridge-secrets:/state/bridge-secrets
      - turn-secrets:/state/turn-secrets
      - web-config:/state/web-config
    networks: [control]
    restart: 'no'
  db:
    build: {context: ., dockerfile: infra/docker/db/Dockerfile}
    depends_on:
      bootstrap: {condition: service_completed_successfully}
    volumes:
      - db-data:/var/lib/postgresql/data
      - db-secrets:/run/charmeet/db:ro
    networks: [database]
    healthcheck:
      test: [CMD, /usr/local/bin/charmeet-db-health]
      interval: 10s
      timeout: 5s
      retries: 15
    restart: unless-stopped
  migrate:
    build: {context: ., dockerfile: infra/docker/api/Dockerfile}
    command: [charmeet, db, migrate]
    depends_on:
      db: {condition: service_healthy}
    volumes:
      - app-secrets:/run/charmeet/app:ro
    networks: [database]
    restart: 'no'
  api:
    build: {context: ., dockerfile: infra/docker/api/Dockerfile}
    env_file: .env
    depends_on:
      migrate: {condition: service_completed_successfully}
    volumes:
      - app-secrets:/run/charmeet/app:ro
    networks: [edge, database, control]
    healthcheck:
      test: [CMD, /usr/local/bin/charmeet-api-health]
      interval: 15s
      timeout: 5s
      retries: 10
    restart: unless-stopped
  worker:
    build: {context: ., dockerfile: infra/docker/worker/Dockerfile}
    env_file: .env
    depends_on:
      api: {condition: service_healthy}
    volumes:
      - app-secrets:/run/charmeet/app:ro
    networks: [database, control, egress]
    restart: unless-stopped
  prosody:
    build: {context: ., dockerfile: jitsi/Dockerfile.prosody}
    env_file: .env
    depends_on:
      api: {condition: service_healthy}
      bootstrap: {condition: service_completed_successfully}
    volumes:
      - signaling-secrets:/run/charmeet/signaling:ro
      - prosody-data:/var/lib/charmeet/prosody
    networks: [signaling, control]
    healthcheck:
      test: [CMD, /usr/local/bin/charmeet-prosody-health]
      interval: 15s
      timeout: 5s
      retries: 15
    restart: unless-stopped
  jicofo:
    build: {context: ., dockerfile: jitsi/Dockerfile.jicofo}
    depends_on:
      prosody: {condition: service_healthy}
    volumes:
      - focus-secrets:/run/charmeet/focus:ro
    networks: [signaling]
    restart: unless-stopped
  jvb:
    build: {context: ., dockerfile: jitsi/Dockerfile.jvb}
    env_file: .env
    depends_on:
      prosody: {condition: service_healthy}
    volumes:
      - bridge-secrets:/run/charmeet/bridge:ro
    networks: [signaling, media]
    ports:
      - '10000:10000/udp'
    restart: unless-stopped
  jitsi-web:
    build: {context: ., dockerfile: jitsi/Dockerfile.web}
    env_file: .env
    depends_on:
      prosody: {condition: service_healthy}
    volumes:
      - web-config:/run/charmeet/web-config:ro
    networks: [edge, signaling]
    restart: unless-stopped
  gateway:
    build: {context: ., dockerfile: infra/docker/gateway/Dockerfile}
    env_file: .env
    depends_on:
      api: {condition: service_healthy}
      jitsi-web: {condition: service_started}
    networks: [edge]
    ports: ['80:80/tcp', '443:443/tcp']
    volumes:
      - caddy-data:/data
      - caddy-config:/config
    restart: unless-stopped
  turn:
    build: {context: ., dockerfile: infra/docker/turn/Dockerfile}
    env_file: .env
    depends_on:
      bootstrap: {condition: service_completed_successfully}
    volumes:
      - turn-secrets:/run/charmeet/turn:ro
      - turn-certs:/run/charmeet/turn-certs
    networks: [media]
    ports:
      - '3478:3478/udp'
      - '3478:3478/tcp'
      - '5349:5349/tcp'
      - '49160-49200:49160-49200/udp'
    restart: unless-stopped
networks:
  database: {internal: true}
  signaling: {internal: true}
  control: {internal: true}
  edge: {}
  media: {}
  egress: {}
volumes:
  db-data: {}
  db-secrets: {}
  app-secrets: {}
  signaling-secrets: {}
  focus-secrets: {}
  bridge-secrets: {}
  turn-secrets: {}
  turn-certs: {}
  web-config: {}
  prosody-data: {}
  caddy-data: {}
  caddy-config: {}
```

**Skeleton limitations to resolve before implementation release:** split `app-secrets` into runtime, migration and worker-specific volumes so migration credentials/signing keys are not available to unrelated processes; implement `bootstrap` propagation of shared pairwise credentials into correctly scoped volumes; ensure no unnecessary control-network access; provision TURN certificates automatically (ACME issuer or operator-supplied cert with verified renewal, not a nonexistent default); set relay port range to match actual coturn config and NAT; configure JVB advertised IP and Colibri WebSocket if supported/needed; verify exact upstream internal ports and generated config paths; configure health checks for Jicofo bridge registration, JVB, web and TURN. API readiness for startup dependency must check DB and keys but not require Prosody before Prosody starts (avoid cycle); expose separate aggregate conferencing readiness for user-facing diagnostics. Add resource limits, ulimits and security profiles based on tests. `service_started` is not media readiness. Source build must pass acceptance tests with these gaps closed. The final code must not merely ship this skeleton as functioning deployment.

Edge routing blueprint:

```caddyfile
{$CHARMEET_DOMAIN} {
    encode zstd gzip
    header Referrer-Policy "no-referrer"
    @api path /api/*
    handle @api {
        reverse_proxy api:3000
    }
    handle {
        root * /srv/portal
        try_files {path} /index.html
        file_server
    }
}
{$CHARMEET_MEDIA_DOMAIN} {
    header Referrer-Policy "no-referrer"
    reverse_proxy jitsi-web:8000
}
```

Gateway image builds static portal at build time and includes Caddyfile. Production config adds strict CSP, frame-ancestors for media origin only from portal, trusted origin permissions policy, no-store sensitive paths and no access-log query leakage. Review upstream Jitsi CSP/service worker/WebSocket behavior; avoid overriding required Jitsi headers blindly. `/internal/*` not forwarded; media origin routes only to required Jitsi services, no open generic reverse proxy. Upstream Jitsi web normally proxies XMPP and relevant bridge WebSocket routes; verify routing and forwarding host headers against pinned release. Explicitly configure trusted proxy IPs and remote IP handling; reject arbitrary forwarded headers. Enable HTTPS for portal and media and test certificate renewal. Do not use HTTP for production camera/mic or auth.

### 12.5 `.env.example` (nonsecret site settings)

```dotenv
CHARMEET_DOMAIN=meet.example.org
CHARMEET_MEDIA_DOMAIN=rtc.meet.example.org
CHARMEET_TURN_DOMAIN=turn.meet.example.org
CHARMEET_PUBLIC_IPV4=203.0.113.10
CHARMEET_TIMEZONE=UTC
CHARMEET_ALLOW_GUESTS=true
CHARMEET_MAX_MEETING_MINUTES=240
CHARMEET_EARLY_START_MINUTES=15
CHARMEET_TURN_ENABLED=true
# Optional: configure via validated overrides, credentials in mounted secrets.
CHARMEET_SMTP_ENABLED=false
```

`203.0.113.10` is documentation-only; replace with routable server/public NAT address. Use validated hostnames with no scheme/path, valid timezone and ranges. No private tokens, passwords or default Jitsi shared secrets in `.env.example`. Default local dev mode must use separate explicit development config and TLS or localhost browser-secure context, not production guest defaults. `CHARMEET_*` values are translated by wrappers into release-correct upstream settings such as `PUBLIC_URL`, `ENABLE_AUTH`, `AUTH_TYPE=jwt`, `JWT_ALLOW_EMPTY=0`, `ENABLE_GUESTS=0` for anonymous XMPP bypass prevention, `JWT_APP_ID`, `JWT_APP_SECRET`, `JVB_ADVERTISE_IPS`, lobby and TURN configuration. Verify exact variable support/semantics in pinned source; do not assume these alone enforce role/lobby policy. Configure issuer/audience and internal XMPP domains explicitly. Internal domains need not resolve publicly. Authenticated restricted application guests still use the JWT path. Validate upstream P2P behavior: recommend disabled in P0 for predictable media routing and enforcement tests; if enabled later, document different IP exposure and bandwidth/privacy trade-off.

## 13. Installation, DNS, TLS, TURN and README requirements

### 13.1 Host prerequisites

Supported initial target: Linux x86_64 server, Docker Engine and Compose plugin installed using official Docker instructions [R11]. Arm64 release only after all Jitsi/Java/native image dependencies, coturn and application images tested natively; publish compatibility matrix, do not claim untested ARM deployment. Public static routable IP or explicit NAT mappings, DNS control, outbound access for build/certificates, accurate clock (NTP), persistent disk and sufficient bandwidth. Suggested pilot starting point 4 vCPU, 8 GB RAM, SSD and stable uplink; this is an engineering estimate for small trials, not capacity guarantee. Media CPU, network and concurrent rooms determine actual capacity. A home server behind CGNAT cannot assume incoming UDP reachability; use a public reachable host or tested relay design. Firewall settings must be compatible with Docker's forwarding rules; verify externally, not just `ufw status`. Keep host OS patched and SSH restricted.

### 13.2 DNS example

| Type | Name | Value | Purpose |
|---|---|---|---|
| A | `meet.example.org` | server public IPv4 | portal and API |
| A | `rtc.meet.example.org` | server public IPv4 | Jitsi web/signaling |
| A | `turn.meet.example.org` | server public IPv4 or dedicated TURN IP | NAT relay |
| AAAA (optional) | each public hostname | configured reachable IPv6 | only when end-to-end IPv6 tested |

Use DNS-only records for media/relay where HTTP CDN proxy would not support UDP/TURN. If reverse proxy or CDN used for portal, explicitly test WebSockets, no caching sensitive routes and correct IP trust. A CNAME to stable hostname is acceptable where provider supports it. No MX/SPF/DKIM required for video conferencing; SMTP reminder delivery optional and follows email provider/PostCairn instructions. No public DNS needed for internal Prosody XMPP virtual hosts. Verify with `dig +short meet.example.org A` etc. Avoid publishing AAAA before IPv6 media is functional. DNS changes external to app are manual or provider-specific; `docker compose up` cannot provision arbitrary DNS/firewall automatically.

### 13.3 Network ports

| Direction / port | Purpose | Notes |
|---|---|---|
| inbound TCP 80 | HTTP redirect / ACME HTTP validation | Caddy, allow if HTTP challenge used |
| inbound TCP 443 | HTTPS portal & media signaling / WSS | both hostnames via SNI |
| inbound UDP 10000 | JVB media | direct path, must advertise reachable public IP |
| inbound UDP/TCP 3478 | TURN/STUN | authenticated relay allocations; STUN rate limited |
| inbound TCP 5349 | TURN over TLS | valid TURN hostname certificate |
| inbound UDP chosen relay range (example 49160–49200) | TURN relayed media | exact range in coturn; size for workload and test exhaustion |
| optional TCP 443 on dedicated TURN IP/host | TURN TLS through restrictive firewalls | not on Caddy's same bound address unless explicit compatible multiplexing design |
| management SSH (operator-defined port) | host admin | trusted source addresses only |
| private DB 5432, XMPP/bridge/control endpoints | backend | no public host mappings |

Outbound media/ICE and return traffic, DNS, HTTPS/ACME and optional SMTP must be allowed as required. NAT forwards both published media and relay ports; choose JVB public advertised IPs, coturn external-ip mapping and actual container relay address according to network. UDP 10000 does not pass through standard HTTP reverse proxy. Use external test clients across different networks, not just same LAN. Check no open relay: temporary TURN REST credentials signed by dedicated secret and bounded TTL; restrict peer addresses (loopback, link-local, private infrastructure, multicast and other forbidden ranges), quotas and allocation rate. Configure realm/TLS and certificate renewal; verify credential and relay reachability. Browser receives temporary ICE credentials through approved Jitsi mechanism. Do not publish shared TURN signing secret. TURN does not decrypt DTLS-SRTP media just by relaying packets.

### 13.4 Deployment tutorial for README

1. Install supported Docker Engine and Compose v2, confirm `docker version` and `docker compose version`; check supported host/architecture and disk/bandwidth. Confirm `git` or download release archive with checksums.
2. Clone actual published repository or extract release. Proposed URL below is placeholder until project is published.

```bash
git clone https://github.com/chartaab/charmeet.git
cd charmeet
cp .env.example .env
# Edit domains, public IP and policy defaults; configure DNS and firewall.
chmod 600 .env
docker compose config --quiet
docker compose up --build -d
docker compose ps -a
```

3. Inspect initialization logs and health. `bootstrap`/`migrate` should exit zero; long-running services healthy. API health alone is not sufficient; use aggregate doctor and a test meeting. TLS may need DNS propagation/ACME time. If failure, inspect bounded logs, do not delete data volumes.

```bash
docker compose logs --tail=100 bootstrap migrate
docker compose logs --tail=100 api prosody jicofo jvb gateway turn
docker compose exec api charmeet doctor
docker compose exec api charmeet admin create --username admin --email admin@example.org
```

4. Open `https://meet.example.org`, authenticate, complete MFA, create test users Alice and Bob through `/admin`. Alice creates meeting and invites Bob; Bob signs in and joins directly after Alice starts. Open private browser window, enter guest name, verify lobby, approve from Alice's screen. Test an authenticated uninvited user, rejection, revocation, wrong-room token and meeting end. Test video/screenshare and external network/relay path. README includes screenshots when application implemented.
5. Document stop/start and update. `docker compose stop` and `docker compose up -d` preserve state. `docker compose down` normally preserves named volumes; NEVER use `down -v` on production unless destructive reset explicitly intended with verified backup. Re-run source builds with `docker compose up --build -d`; upgrade according to release migration procedure. `docker compose logs --tail=100 -f api` for follow logs with redaction; no `docker system prune --volumes` suggestions for troubleshooting.

### 13.5 README mandatory outline

- What CharMeet is, scope, screenshots, features and open-source license/attribution.
- Quickstart including exact single-command Compose startup and CLI admin create; environment variables reference and default policies.
- Host requirements, supported CPU/OS/browser matrix, DNS, ports, NAT, TLS and TURN; local dev vs public deployment; reverse-proxy override.
- Admin guide (create/disable user, reset password, MFA recovery, roles), user guide (create/schedule/invite/join, host controls, guest waiting states), calendar and language.
- Security model with distinction between registered vs invited vs guest, E2EE limitations, recording disabled by default, session/token policy, backups and vulnerability reporting.
- Health, logs, doctor, common issues and remediation; backup/restore, version upgrade and rollback, data export, safe shutdown.
- Developer guide, repo map, tests, Jitsi upstream patch workflow, design snapshot workflow (no public key), contribution and roadmap.
- Publicly link docs/API reference and exact release artifacts only once published; no fabricated install badge, security certification or uptime.

### 13.6 Troubleshooting runbook

| Symptom | Checks | Corrective action |
|---|---|---|
| Domain doesn't resolve / TLS invalid | DNS A/AAAA, public ports 80/443, Caddy ACME logs | Fix DNS/port/clock; remove unreachable AAAA; avoid repeated issuance loops |
| Portal ready, no meeting starts | API aggregate readiness, Prosody gate, Jicofo authenticated XMPP and bridge registration | Correct credentials/config/version mismatch, reconcile start lease; never disable auth to test production |
| User can enter room but no audio/video | ICE stats, UDP 10000 externally, JVB advertised IP, browser permission | Fix NAT/firewall/advertised IP, test TURN, inspect local permission |
| Works on office LAN, fails remote | Public candidate, NAT hairpin, UDP reachability, TURN TLS and relay range | Correct IP mapping and relay; test remote network with real participants |
| Guest stuck waiting | Host online/cohost authority, lobby request status, policy events, grant expiry | Refresh through app; reconcile events; don't disable lobby globally |
| Invited user asked for approval | Actual signed-in immutable ID, occurrence membership, invite revoked, policy generation | Correct invite or account, renew grant; never bypass on display name/email alone |
| Invite revoked but user remains | Control acknowledgment, stale session generation, lease expiry | Pending/degraded UI, retry and force disconnect through protected operator path |
| DB startup fails | Disk space/ownership, persistent secrets vs DB, version compatibility | Restore correct secrets/data, repair owner safely, follow upgrade runbook |
| Admin locked out | CLI recovery, server operator authorization, MFA reset audit | Reset password/MFA explicitly, revoke sessions, re-enroll |
| Container build fails | pinned dependency/image availability, arch, proxy, disk | Use supported release/arch, validate build logs; no unpinned latest substitution |

## 14. Security and privacy

### 14.1 Threat model

Assets: user credentials, session tokens, invitation records, meeting metadata, host authority, media streams, chat, JWT key, service secrets, backups and optional recordings. Threat actors: anonymous link holder, malicious member, hostile browser client/XMPP implementation, compromised guest, abusive moderator, internet scanner/DoS, compromised dependency/container, insider with admin/host access, leaked credentials. Server operator/root is trusted in default topology; not cryptographically excluded from metadata or bridge access. Admin UI role separation reduces access but does not stop a root operator changing code or reading host secrets. State trust assumptions explicitly to corporate users.

| Risk | Mitigation and verification |
|---|---|
| Open room creation | No anonymous XMPP fallback; exact-room grant, start lease, raw XMPP/focus request tests |
| Lobby bypass | Locked server-side membership, direct only active invited user, alternate endpoint/affiliation/room-password tests |
| Host privilege escalation | Server role mapping, disable auto moderator, reject raw mutation, scoped co-hosts |
| Token replay/leak | short TTL, dedicated key, exact room, server grant state, redacted query, no external scripts, reject duplicate binding |
| Link enumeration/forwarding | random slug, rate limits, generic denial, link rotation, explicit lobby |
| Credential compromise | Argon2id, MFA for admins, session rotation/revocation, password recovery controls |
| CSRF/XSS/iframe injection | origin+CSRF check, CSP, escaping, strict allowed media origin, no arbitrary HTML/URLs |
| Service impersonation/replayed events | network segmentation, purpose credentials, mTLS or equivalent authenticated encryption, signatures, timestamp/nonce, idempotence |
| Guest identity spoofing | unverified labels, server-assigned identity, no email-based bypass, reject controls |
| TURN open relay and amplification | short-lived auth, quotas, forbidden IP ranges, rate limits, no public static credentials |
| Denial of service | caps on auth, join, lobby, connections, room duration and participants; reserve control resources, per-IP/account throttles; external DDoS mitigation as needed |
| Data leakage | minimum metadata, permission checks on detail/list/export/event, scoped logs, retention and encrypted backups |
| Supply-chain issue | pinned upstream releases/deps, patch review, SBOM, signatures and CVE triage |

### 14.2 Account and session security

Use Argon2id with parameters calibrated against host and current password-storage guidance [R12]; store salt/parameters in encoded hash, no reversible passwords. Permit passphrases/password manager paste, enforce sensible minimum length, block common passwords and cap pathological length; don't rely on periodic forced changes absent compromise. Temporary passwords expire and force reset before any other app action. One-time enrollment/reset tokens stored hashed, expire, single-use and invalidated on policy changes. Rate-limit by account and source with safe backoff; avoid user enumeration and permanent DoS lockout. TOTP MFA mandatory for privileged admin in P0, optional member MFA; encrypt TOTP secret with dedicated key, hash recovery codes, show once. CLI recovery with host audit. Consider WebAuthn P1. Sessions opaque 256-bit random; store hash, Secure HttpOnly SameSite cookie scoped to app hostname/path, rotate on auth/elevation/password change; idle/absolute lifetime, logout revocation, no session in localStorage. CSRF token + Origin validation on mutations; logout POST. Account disable revokes all sessions/grants and disconnects active rooms; enforce policy version in API and gate. Separate guest-session cookies, bounded TTL, only specific occurrence, no access to authenticated API. Strict session fixation prevention.

### 14.3 Encryption model

- HTTPS with modern TLS for portal, API, Jitsi signaling and TURN TLS where configured. WebRTC media uses DTLS-SRTP in default Jitsi. When media traverses JVB, transport encryption is terminated for forwarding; do not market standard bridge mode as end-to-end encrypted against server operators [R9].
- Optional Jitsi E2EE requires supported clients and compatible features; test and clearly communicate supported browsers, participants, key handling and failure behavior. E2EE generally conflicts with server-side recording/transcription; disable incompatible combinations. No promise all signaling/chat/metadata are E2EE. P0 may ship standard transport encryption only; mark E2EE separately as validated optional feature after compatibility spike. Never silently downgrade from enforced E2EE mode; if later available, fail unsupported participants with explanation.
- Private control plane uses authenticated service channels; production multi-host control/XMPP links encrypted and authenticated. Single-host isolated networks not substitute for service identity; document transport implementation and inspect internal exposure.
- At rest: host disk/volume encryption recommended for DB, Jitsi persistent data, logs and backups. PostgreSQL does not become transparent full DB encryption merely because TLS enabled. Application encrypts high-value fields (MFA seeds, configured integration secrets) using reviewed authenticated encryption and separate keys; key ID/version supports rotation. DB backups encrypted independently with protected recovery key. Optional recordings use private encrypted storage and scoped retrieval, never public directories.
- No default recording, no persistent RTP logs, no automatic third-party analytics, external avatar/CDN fetching or AI transcription. Configure browser permissions and privacy notice. IP addresses and meeting metadata can be personal data; retention and access must be documented. Chat ephemeral by default, but participants can copy or record locally; platform cannot guarantee prevention of screen capture.

### 14.4 Application and infrastructure hardening

Validate request schemas, cap field size, sanitize display names, descriptions and chat rendering, prevent injection/SSRF (no arbitrary fetch/redirect/user URL to internal services). Parameterized SQL. Enforce resource permissions server-side on every list/search/export. Strict CORS (same-origin default), CSP adapted for Jitsi and no uncontrolled iframe/embed origins, `frame-ancestors` for app and media, `Permissions-Policy` limited to necessary capabilities, HSTS after TLS deployment verified, secure cache rules. Avoid mixed content. WebSocket origin validation where applicable. Secrets file permissions, least privilege containers, no privileged or host network by default, read-only filesystem where compatible with upstream, drop capabilities, default seccomp/AppArmor, no Docker socket. Run nonroot where image supports; document exceptions and security review. Pin images, audit patched Jitsi sources, dependency vulnerabilities and OS packages; update on upstream security releases. Validate logs never include authorization headers, raw JWT query, passwords, chat, SDP/ICE candidates or private titles unnecessarily. Disable public debug endpoints and XMPP admin APIs. Rate-limit join and signaling resource usage with application and gateway controls; raw UDP DDoS requires upstream provider/network measures. Quotas per meeting/account and concurrent starts. Avoid hardcoding internal addresses in public client bundle except intended signaling/media endpoints.

### 14.5 Audit and retention

Record login outcome (minimized), admin creation, account status/role changes, session revocation, MFA recovery, meeting create/update/cancel/start/end, invitation changes, lobby decisions, removal/ban, policy update and emergency termination with actor/target/time/reason/outcome/request ID. Audit event immutable to ordinary app roles, separate export permission. Operator with DB root can modify data; don't claim tamper-proof without external append-only signed sink. Restrict audit detail and retention, default proposed 90 days configurable; business meeting history default proposed 180 days; join grants and guest sessions short TTL plus limited security retention (e.g. 7 days). Document configurable retention and deletion/export rights, honor organization/legal requirements. No raw JWT, passwords, MFA seeds, message content or media payload. Aggregate metrics not labeled with user/meeting names. Privacy notice identifies self-hosting organization as operator; do not claim automatic GDPR/other compliance certification.

## 15. Scheduling, invitations and delivery jobs

P0 instant and one-off scheduled events, `.ics` export, in-app notifications and copy link. Store UTC start/end and IANA timezone, validate timezone and offset, preserve local scheduling intent. For DST nonexistent/ambiguous local time, show explicit choice or reject rather than silent normalization. iCalendar UID stable per event, sequence increments on significant updates, DTSTAMP, DTSTART/DTEND, SUMMARY, LOCATION/URL as appropriate, proper escaping/line folding (use reviewed library, RFC 5545 [R13]); cancellation updates and recurrence P1. No token/JWT in `.ics`. Default reminder delivery optional; SMTP only if admin configures explicit host/port/TLS/sender credentials. Support Chartaab PostCairn as optional SMTP integration, not mandatory dependency. Email link conveys locator only. Invite-by-email guest is not a registered direct participant; invitations to existing accounts store exact local IDs. Notification preferences and resend controls; no open arbitrary email relay; prevent address enumeration and abuse. If mail service down, meeting creation/in-app invites still succeed; show notification pending/failed to organizer.

Jobs: transaction writes outbox with occurrence/version and job key; worker claims with bounded lease via `FOR UPDATE SKIP LOCKED`, commits claim, performs external effect with timeout and idempotency where possible, marks done or backoff/retry. A crash after sending SMTP and before commit may duplicate notification; use stable message ID and document at-least-once delivery, do not promise exactly-once email. On reschedule/cancel, invalidate stale reminders via version check. Worker also reconciles start leases, idle meetings, policy generations, stale guest sessions, admission acknowledgments, account disable propagation and retention. Operations UI shows job counts, oldest pending age, errors (redacted), retry allowed failures and dead-letter state. Control/ban retries have higher priority than routine reminders; avoid unbounded queue delay. Core meeting policy cannot depend on optional mail queue.

P1 recurrence stores rule in local time plus timezone and materializes bounded upcoming occurrences (unique series/occurrence identity), per-occurrence exception/cancellation and invite snapshots. Never reuse internal room identity across recurrence. Teams invitations snapshot member IDs with explicit live revocation handling; don't grant automatic direct access on later membership change unless stated policy. Optional calendar integrations use least-scope OAuth with encrypted tokens and explicit admin opt-in. No provider dependency for base scheduling.

## 16. Monitoring, performance and scaling

### 16.1 Health and diagnostics

Expose admin dashboard (no public sensitive metrics): version/commit, DB/migration health, API/worker readiness, Prosody authenticated connectivity and gate version, Jicofo bridge registration, JVB reachability and load, TURN allocation test/cert validity, gateway TLS/DNS and clock, active meeting/participant counts, pending lobby/approval backlog, job errors, disk/memory pressure. Use upstream health/metrics supported by pinned Jitsi release; test whether endpoint checks actual conference creation or merely process liveness. `charmeet doctor` checks config, DNS resolved IP, cert expiry, ports, DB schema, secret file presence (not values), service auth/control events and bridge status. Remote reachability and actual cross-network video require external browser probes; local port-open check insufficient. Diagnose STUN/TURN path and packet loss via browser/WebRTC stats without persisting SDP or participant identifiers by default. User UI shows connection quality and suggestions. Optional Prometheus/Grafana profile, no mandatory cloud telemetry. Metrics labels avoid high cardinality; audit vs diagnostic log separation. Log rotation and disk alerts, structured correlation IDs, redaction tests.

### 16.2 Capacity and media engineering

For N participants, each publishing one stream of average bitrate b, crude worst-case all-to-all SFU egress `N * (N-1) * b`; actual Jitsi simulcast/adaptive forwarding, active-speaker limits, audio and screen shares change this materially. Example 10 participants at 0.8 Mb/s each: naive egress 72 Mb/s plus overhead, not a guaranteed observed rate. TURN traffic and screen sharing add load; relay may consume both ingress and egress bandwidth. Design for peak concurrent rooms and media packets, not number of registered accounts. Configure JVB port, CPU/memory and participant caps after benchmark; avoid unbounded room size. Use upstream bitrate/last-N/adaptation options validated on pinned version. Video quality and networking vary by client; do not invent scalability limits. Reserve CPU/DB connection capacity for admission/revocation even under bridge saturation. Baseline service objectives (targets, not measured): API p95 <300 ms for ordinary metadata at agreed load, local grant validation p95 <100 ms, lobby decision acknowledged within 2 s under healthy stack, revocation within 5 s healthy, policy lease max 30 s; instrument and test. Set realistic startup/join time targets per network/browser; measure video start, packet loss, RTT, jitter, freeze time, reconnect success. P0 pilot benchmark at 2, 5, 10, 20 participants per room and multiple rooms; document tested machine, browser, codec, network and quality. Do not advertise 20-person production capacity solely from test plan.

### 16.3 Scaling path

P0 single host, one JVB, one PostgreSQL, no HA claim. Increase CPU/RAM/network or separate JVB onto public reachable media host as measured. Upstream Jitsi scalable setup supports multiple videobridges selected by Jicofo [R10]; design documented extension for adding bridges with unique public reachable addresses/ports and secure XMPP registration. Shared API/DB state, leader/lease for reconciliation, no sticky in-memory grants. Multi-host signaling and policy channel must use secure transport and fail-closed semantics; do not share anonymous guest trust across rooms. Multiple Jicofo/Prosody nodes, federation/multi-region or Kubernetes are P2, require separate topology validation, session recovery and capacity plans. No automatic high availability from Compose restart. Jibri recording requires separate capacity and consent/security design; typically distinct recording workloads rather than same host as saturated bridge. Keep recorder service credentials separate and restricted to explicitly approved recording sessions. Document data retention and access, visible recording indicators, operator/legal consent settings; no silent capture.

## 17. Backup, disaster recovery and upgrades

Persistent state: DB, encrypted key/secret volumes, configuration `.env` and version manifest, approved theme, Caddy ACME state where appropriate, Prosody persistent data if used, optional recordings. Live media sessions cannot be restored from DB dump; active meetings will disconnect during server recovery. On restore reconcile DB occurrences as ended/interrupted or require explicit owner restart in new occurrence; do not revive old JWTs/grants. Rotate session/grant epoch after restore and revoke stale sessions where necessary. Back up DB with consistent `pg_dump`/approved PITR procedure and correct secrets/config versions; encrypt before off-host transfer. Separate restricted backup credentials, verify checksums, retention and restore drill. Never tar live PostgreSQL data directory as a guaranteed consistent backup. Back up secrets with strong encryption/recovery key stored separately; loss of MFA encryption key requires documented reset. Use named volumes and explicit restore mapping. Proposed small installation target RPO 24 h with daily backups, RTO 4 h after restore drill; not SLA until validated. For stricter corporate requirements, implement continuous WAL/PITR and test failover. Document backup without including raw JWTs/recording content in logs.

Upgrade: read compatibility/release notes, backup, maintenance/drain active meetings or schedule downtime, ensure same Jitsi release family across components, pin new version, execute migrations under lock, build and restart changed services, run doctor and auth/lobby/media smoke tests, resume. Never swap PostgreSQL major tag over existing data without supported upgrade procedure. Prefer backward-compatible expand/contract migrations; irreversible rollback requires restore matching DB/secrets/config/images and may lose post-backup changes. Don't silently downgrade schema or restore stale invitation policy. Upstream Jitsi updates require rebase of UI/admission patchset, exact hook ordering tests and adversarial suite before release. Rehearse update from previous supported release with existing users, meetings and secrets; no default passwords or duplicate admin. Document security advisory process and urgent patch path. Compose alone cannot live-migrate ongoing media; communicate downtime.

## 18. Verification and security test matrix

### 18.1 Mandatory release acceptance

| ID | Scenario | Required outcome |
|---|---|---|
| D01 | Clean supported Linux host, exact documented command | All containers build/start, bootstrap/migrate zero, DB ready, Jitsi bridge registered, no manual secret generator or config patch |
| D02 | Repeated `docker compose up --build -d`, restart host | Secrets/accounts/meetings persist, migrations safe, no duplicate setup |
| D03 | Missing/bad config or existing DB with missing secrets | Explicit fail; no unsafe defaults, no overwrite or destructive reset |
| D04 | No Specimen token/network at build/runtime | Approved bundled or neutral theme works, no secret dependency |
| D05 | CLI admin create, duplicate, weak password and reset | Hidden prompt, valid admin only, no default credential, safe conflict, revoke/audit |
| A01 | Guest attempts create/schedule via API, raw room URL or XMPP | Denied; no room or media resources allocated |
| A02 | Active member creates instant and scheduled meeting | Authorized owner, unique link/room, correct windows/time zone |
| A03 | Invited logged-in user in active meeting | Direct entry as participant without host approval |
| A04 | Logged-in uninvited user / anonymous guest | Lobby only; no main-room roster/media/chat until host approval |
| A05 | Anonymous user with forwarded invitation or matching name | Still lobby; no identity-based bypass |
| A06 | Nonhost invited user arrives first | Wait; cannot start room or become moderator |
| A07 | Owner and delegated co-host start concurrently | Single protected room, no duplicate activation |
| A08 | Unrelated system admin or ordinary participant tries approve | Denied; admin role alone not meeting moderator |
| A09 | Direct raw XMPP role change/lobby toggle/room password/alternate room | Rejected server-side; UI config bypass irrelevant |
| A10 | Forged, wrong-room, expired, missing, wrong issuer/audience JWT | Rejected; exact-room mandatory, no fallback |
| A11 | Reuse grant concurrently / reconnect / stolen expired grant | Unauthorized replay denied; legitimate reconnect fresh grant |
| A12 | Revoke invite or disable user during handshake | Stale grant denied, already admitted disconnected with ack |
| A13 | Simultaneous approve/reject, stale request, cross-room request ID | Single authorized decision; conflict/idempotence; no cross-room admission |
| A14 | Guest reject, retry cooldown, ban and new session | Deny appropriate session, rate limit, document anonymous ban limits |
| A15 | End/cancel races join | End generation wins, no new join, room destroyed and media freed |
| A16 | Host loss, cohost absent/present, reconnect | No ordinary auto-promotion, grace/policy enforced |
| A17 | API/DB/policy channel partition, Prosody restart | Fail closed for new joins; bounded lease and reconciliation |
| A18 | Guests disabled, suspension and role changes | Server-enforced for all routes, no unauthorized new connection |
| S01 | CSRF, XSS, IDOR, path traversal, brute-force and user enumeration | Security tests pass; no token/content leaks |
| S02 | Log and image scan with seeded secret markers | No credentials/JWTs in logs, frontend bundle, image layers or build args |
| S03 | TURN auth and forbidden peer tests | No open relay/internal access; quotas and TLS work |
| S04 | Backup/restore, credential/key recovery and revocation | Restore verified, old join grants unusable, no active-room resurrection |
| M01 | Two clients across distinct networks, UDP media | Audio/video, share, chat, leave, reconnect work |
| M02 | UDP-blocked client, configured TURN | Relay succeeds in supported network; failure guidance otherwise |
| M03 | Browser/device permission denied and switch | Clear errors, retry and device changes without auth bypass |
| M04 | Tested browser matrix / mobile Safari and Android Chrome | Supported paths work; unsupported capability clearly indicated |
| M05 | Peak pilot load and bridge failure | Measured performance, control plane responsive, no admission bypass |
| U01 | Keyboard, screen reader, RTL, contrast, mobile viewport | Accessible flows, correct token mapping, no inaccessible lobby controls |
| U02 | Scheduled meeting across DST, reschedule/cancel, ICS export | Correct times, no duplicate occurrence/incorrect timezone |
| O01 | Upgrade previous release with users/meetings/secret state | Compatible schema and credentials, full security smoke test |

Unit tests for policy truth table and state transitions are necessary but insufficient. Test against actual Prosody/Jicofo/JVB and custom Jitsi UI on release images. Build raw XMPP/BOSH/WebSocket adversarial harness that does not rely on UI. Inspect that unauthorized clients cannot receive media or room data, not merely that UI displays waiting. Validate hook priorities and alternate component routes. Use synthetic test accounts/rooms, no real credentials or personal media in fixtures. Include race tests with timeouts, network partitions, duplicate events and process restarts. Security review focused on authorization, token, lobby and supply chain before public production release. Test direct network and TURN independently; use virtual camera/mic fixtures for automation and real device checks. Run penetration test scope on controlled own infrastructure. No assertion of security certification before audit.

### 18.2 CI/CD

PR: frozen lockfile install, lint/format/typecheck, unit policy, integration with ephemeral PostgreSQL, migration drift, OpenAPI schema diff, secret/dependency scanning, SBOM, SAST, frontend accessibility and UI snapshots, Jitsi patch application/build, Prosody tests. Trusted integration workflow boots actual Compose stack and browser/adversarial tests. Untrusted forks receive no design or signing secrets. Avoid privileged runners or Docker socket exposure beyond isolated CI host. Release: build source-based and pinned prebuilt container images; sign artifacts/provenance and publish digests/checksums. Test exact source-build command on clean Linux VM; publish supported x86_64, and arm64 only after native validation of every service. Compose release includes lockfile, Dockerfiles, initialization scripts, patches or licensed upstream source acquisition, approved design snapshot, docs, example config, version manifest, source/license notices. Verify upgrade/restore and security smoke tests. Do not ship floating `latest` as production default. Provide versioned image override for operators avoiding source build, offline bundle or registry mirror guidance later. Record known limitations, supported release policy and dependency/security update cadence.

## 19. Engineering milestones and release process

| Milestone | Deliverables | Gate |
|---|---|---|
| M0 — technical proof | Pin Jitsi versions; actual JWT/lobby role mapping, exact-room gate, deny raw room creation, direct invited vs lobby, forced revocation, JVB/TURN networking; name/license/Specimen permissions | Real two/three-browser and raw XMPP proof; no bypass; startup feasibility |
| M1 — deployment foundation | Monorepo, Compose, secret bootstrap, DB migration, API/worker, CLI admin, Caddy/HTTPS, upstream Jitsi build, doctor | Clean host starts; secrets persistent; admin CLI works; media ready |
| M2 — identity and portal | Auth/MFA/session, admin user management, member dashboard, directory, theme/RTL | Role and disable tests; no public registration |
| M3 — meeting domain | Instant and schedule, invite/cohost, links, calendar export, occurrence state and grants | State/permission/concurrency tests, no raw creation |
| M4 — conferencing experience | Branded Jitsi, prejoin, waiting room, server-side admission and host controls, participant UX/reconnect | Full A01–A18 policy tests against pinned engine; no media leakage |
| M5 — operations and hardening | Audit, jobs, retention, TURN, metrics/doctor, backup/restore, upgrade, security and load tests | D/S/M/U/O acceptance, code/security review, documented capacity |
| M6 — public release | README, admin/user guides, release artifacts, CI provenance, license, supported platforms, changelog | Verified exact install on clean host; no placeholder secrets; documented limitations |
| Later P1/P2 | Teams/recurrence, SMTP, OIDC, API keys/webhooks, recording, E2EE mode improvements, advanced media | Separate policy, privacy, compatibility and performance tests |

M0 is the major technical risk; do not spend months redesigning UI before proving server-side room/lobby semantics. Estimate delivery after spike based on team capacity and upstream adaptation; this document does not invent implementation duration. For each slice: domain invariants + authorization tests -> service/API -> UI -> end-to-end tests -> operations documentation. Use ADRs for admission mechanism, guest identity, token expiry/revocation, Jitsi fork strategy, version pinning, media NAT/TURN, data retention and design token licensing. Keep features disabled until verified, no frontend-only policy shortcuts. Review upstream security fixes and maintain a small patch surface. Publish community contribution guidance and issue templates.

License proposal: Apache-2.0 for CharMeet code to align with upstream Jitsi Meet/docker-jitsi-meet Apache-2.0 [R14]; alternatively founders may choose another compatible open-source license after review. Preserve upstream copyright/license/NOTICE and mark modified files as required. Audit each component/dependency separately (Prosody, coturn, codecs, fonts/icons and brand assets); do not assume one license covers all. Do not use Jitsi trademark/branding to imply endorsement; present as CharMeet powered by Jitsi, attribute accurately. Design tokens/logos redistribution only with Chartaab authorization; fallback neutral theme if not. Publish `SECURITY.md` with private reporting path and supported versions, contribution/code of conduct, reproducible build instructions. Open-source baseline functional without license activation, proprietary cloud account or hidden required service.

## 20. References and decisions to validate

Primary references (review against pinned release at implementation; no claim of particular current release number):

- [R1] Jitsi Docker self-hosting guide: https://jitsi.github.io/handbook/docs/devops-guide/devops-guide-docker/
- [R2] Jitsi authentication guide: https://jitsi.github.io/handbook/docs/devops-guide/authentication/ and token authentication: https://jitsi.github.io/handbook/docs/devops-guide/token-authentication/
- [R3] Upstream Docker repo/config: https://github.com/jitsi/docker-jitsi-meet (including `env.example`, `docker-compose.yml`)
- [R4] Jitsi IFrame API: https://jitsi.github.io/handbook/docs/dev-guide/dev-guide-iframe/
- [R5] IFrame commands/events: https://jitsi.github.io/handbook/docs/dev-guide/dev-guide-iframe-commands/ and https://jitsi.github.io/handbook/docs/dev-guide/dev-guide-iframe-events/
- [R6] Jitsi server plugin source: https://github.com/jitsi/jitsi-meet/tree/master/resources/prosody-plugins (notably `mod_muc_lobby_rooms.lua`, `mod_token_verification.lua`, token affiliation / wait-for-host modules as present in pinned release); token docs https://github.com/jitsi/lib-jitsi-meet/blob/master/doc/tokens.md
- [R7] Community extensions: https://jitsi.github.io/handbook/docs/community/third-party-software/ (review third-party plugin compatibility and trust independently)
- [R8] Jitsi architecture: https://jitsi.github.io/handbook/docs/architecture/
- [R9] Jitsi security and E2EE: https://jitsi.org/security/ and https://jitsi.org/e2ee-in-jitsi/
- [R10] Scalable deployment and TURN: https://jitsi.github.io/handbook/docs/devops-guide/devops-guide-scalable/ and https://jitsi.github.io/handbook/docs/devops-guide/turn/
- [R11] Docker installation and Compose dependency semantics: https://docs.docker.com/engine/install/ and https://docs.docker.com/compose/how-tos/startup-order/
- [R12] OWASP password storage and session guidance: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html and https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
- [R13] RFC 5545 iCalendar: https://www.rfc-editor.org/rfc/rfc5545
- [R14] Jitsi source/license: https://github.com/jitsi/jitsi-meet and https://github.com/jitsi/docker-jitsi-meet/blob/master/LICENSE
- [R15] Specimen supplied API reference: https://specimen.ariaashrafi.com/sign-in and https://specimen.ariaashrafi.com/api/v1/openapi.json ; authenticated schema/actual brand tokens not retrieved in this specification.
- Internal continuity: prior Chartaab PageSplice, PostCairn and CharWeave specifications use Specimen token snapshots, semantic mapping, no private key in public builds; CharMeet follows that approach.

| Decision | Proposed default / validation required |
|---|---|
| Name/repo | CharMeet / `chartaab/charmeet`; availability/trademark not checked |
| Upstream Jitsi integration | Pin coherent stable release; prove custom admission extension against real hooks; no unverified claims of stock JWT/lobby sufficiency |
| Hostless entry | Wait until host starts; logged-in invitees then direct; grace after host disconnect. Confirm policy with Chartaab if pre-host invitee conferencing desired |
| Admin scope | Manage accounts/policies and emergency terminate, no automatic private room entry |
| Public guests | Permitted by default via opaque link and host approval; admin can require sign-in, anonymous ban evasion limitation documented |
| Meeting creation | Ordinary active registered members receive `meeting:create` by default; admin can restrict |
| Encryption | TLS + DTLS-SRTP baseline; optional validated E2EE distinct from server-side transport encryption; no recording by default |
| Design | Same Specimen API and reviewed shared snapshot; actual brand slug/token values need authorized fetch and redistribution approval; no embedded bearer key |
| Deployment | Linux Compose source build, single-host baseline, external DNS/firewall/public IP prerequisites; coturn TLS/cert renewal and advertised IPs require implementation validation |
| Supported CPU/browser | x86_64 initial, arm64 only after native tests; release browser matrix based on real tests |
| Capacity | Proposed pilot resources and performance targets, not benchmarks or guarantees |
| License | Proposed Apache-2.0; review all component licenses and trademark/asset rights |

**Final implementation requirement:** a user must be able to deploy CharMeet from the released repository with `docker compose up --build -d`, create the first admin through the documented CLI, then manage accounts and meetings entirely via the web URL. Registered and invited users may enter an active meeting directly, everyone else must wait for an authorized host, and neither direct media URLs nor malicious signaling clients may bypass those rules. This Markdown is the design and engineering specification, not already working Compose artifacts. Do not mark P0 complete until the code, actual Jitsi integration, security tests, DNS/TURN paths, source builds and recovery procedures pass the documented acceptance gates.
