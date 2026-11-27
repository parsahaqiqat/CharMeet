# Upstream conferencing references

The [release lock](upstream.lock.yaml) records the exact sources and container images used by the local proof.

- [R1] Upstream Docker self-hosting guide: https://jitsi.github.io/handbook/docs/devops-guide/devops-guide-docker/
- [R2] Upstream authentication guide: https://jitsi.github.io/handbook/docs/devops-guide/authentication/ and token authentication: https://jitsi.github.io/handbook/docs/devops-guide/token-authentication/
- [R3] Upstream Docker repo/config: https://github.com/jitsi/docker-jitsi-meet (including `env.example`, `docker-compose.yml`)
- [R4] Upstream IFrame API: https://jitsi.github.io/handbook/docs/dev-guide/dev-guide-iframe/
- [R5] IFrame commands/events: https://jitsi.github.io/handbook/docs/dev-guide/dev-guide-iframe-commands/ and https://jitsi.github.io/handbook/docs/dev-guide/dev-guide-iframe-events/
- [R6] Upstream signaling plugin source: https://github.com/jitsi/jitsi-meet/tree/master/resources/prosody-plugins (notably `mod_muc_lobby_rooms.lua`, `mod_token_verification.lua`, token affiliation / wait-for-host modules as present in pinned release); token docs https://github.com/jitsi/lib-jitsi-meet/blob/master/doc/tokens.md
- [R7] Community extensions: https://jitsi.github.io/handbook/docs/community/third-party-software/ (review third-party plugin compatibility and trust independently)
- [R8] Upstream media architecture: https://jitsi.github.io/handbook/docs/architecture/
- [R9] Upstream media security and E2EE: https://jitsi.org/security/ and https://jitsi.org/e2ee-in-jitsi/
- [R10] Scalable deployment and TURN: https://jitsi.github.io/handbook/docs/devops-guide/devops-guide-scalable/ and https://jitsi.github.io/handbook/docs/devops-guide/turn/
- [R14] Upstream source and license: https://github.com/jitsi/jitsi-meet and https://github.com/jitsi/docker-jitsi-meet/blob/master/LICENSE
