# Development build scope

| Specification area | Current implementation |
| --- | --- |
| Deployment | Compose bootstraps distinct PostgreSQL administrator, migration, runtime, and MFA secrets. A locked, checksummed migration and database health check precede the API and gateway. Default access is loopback-only. |
| Accounts | Closed CLI provisioning, Argon2id passwords, administrator and optional member TOTP with single-use recovery codes, operator MFA recovery, expiring temporary passwords, credential reset, account disable and re-enable, session revocation and idle/absolute expiry, source and account login limits, and the last-active-administrator guard, profile editing, per-account meeting creation permissions, and a workspace guest-access ceiling. |
| Meetings | Instant and scheduled link creation, optimistic edits, cancellation, link rotation, directory search, invitations and co-host assignments, calendar, and iCalendar export. Co-host assignments do not yet confer live privileges. |
| Portal | Overview, schedule and edit forms, detail, calendar, settings, administration, guest entry, and local device preview. Shared verified Chartaab light and dark tokens and English/Persian UI. |
| Media | A release set is pinned for the technical proof. The portal and API report conferencing as unavailable. |
| Verification | Type checks, frontend and API builds, token integrity, references, and contrast checks, policy/scheduling/calendar unit tests, and an isolated Compose and Chromium integration suite. |

Remaining first-release work includes the Prosody admission extension and control transport, protected Jitsi media and TURN, connection-bound grants, guest lobby and moderation, reconciliation and disconnect acknowledgments, a branded conference UI, release deployment and restore checks, stronger workspace policy and administrative coverage, API contracts, and the cross-network and browser acceptance matrix. Optional P1/P2 capabilities in the architecture are planned separately.

The join policy tests exercise the application decision table in memory. Proof of production admission requires testing independent clients against the actual pinned signaling stack and verifying that denied identities receive no protected media or room state.
