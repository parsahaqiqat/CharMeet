# Development build scope

| Specification area | Current implementation |
| --- | --- |
| Deployment | Compose bootstraps distinct PostgreSQL administrator, migration, runtime, and MFA secrets. A locked, checksummed migration and database health check precede the API and gateway. Default access is loopback-only. |
| Accounts | Closed CLI provisioning, Argon2id passwords, optional TOTP for all accounts with single-use recovery codes, operator MFA recovery, expiring temporary passwords, credential reset, account disable and re-enable, session revocation and idle/absolute expiry, source and account login limits, and the last-active-administrator guard, profile editing, per-account meeting creation permissions, and a workspace guest-access ceiling. |
| Meetings | Instant and scheduled link creation, optimistic edits, cancellation, link rotation, directory search, invitations and co-host assignments, calendar, and iCalendar export. Live co-host privileges remain pending. |
| Portal | Overview, schedule and edit forms, detail, calendar, settings, administration, guest entry, and local device preview. Shared verified Chartaab light and dark tokens and English/Persian UI. |
| Media | The [isolated conferencing proof](../conferencing/proof/README.md) passed organizer-first admission and exact-room scope over BOSH. Two browser contexts joined as organizer and participant and exchanged synthetic audio and video over the media bridge on loopback. The portal and API report conferencing as unavailable. |
| API | User-managed API keys can create meeting records and return shareable links. Keys are limited by the owner’s current creation permission. |
| MCP | Dockerized Streamable HTTP endpoint, account sign-in and per-scope OAuth consent, revocation, meeting workflow tools, scoped workspace administration, and model instructions. |
| Verification | Type checks, frontend and API builds, token integrity, references, and contrast checks, policy/scheduling/calendar unit tests, and an isolated Compose and Chromium integration suite. |

Remaining first-release work includes the Prosody admission extension and control transport, protected conferencing media and TURN, connection-bound grants, guest lobby and moderation, reconciliation and disconnect acknowledgments, a branded conference UI, release deployment and restore checks, stronger workspace policy and administrative coverage, API contracts, and the cross-network and browser acceptance matrix. Optional P1/P2 capabilities in the architecture are planned separately.

The join policy tests exercise the application decision table in memory. Production admission requires verifying the full set of policy scenarios with independent clients against the pinned signaling stack and verifying that denied identities receive no protected media or room state.
