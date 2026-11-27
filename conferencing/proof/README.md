# Conferencing admission proof

Run `pnpm test:conference` with Docker Compose and Playwright Chromium installed. The harness starts the digest-pinned conference web and Prosody images in a temporary Compose project, uses generated test credentials and a synthetic occurrence, and removes the project afterward. It binds the web service to `localhost:8791` with a local self-signed certificate. Set `CHARMEET_TEST_BROWSER` to use an installed Chromium binary.

The browser scenarios exercise the pinned BOSH path with signed test tokens. Prosody confirms that it rejected an invitee's attempt to start a room without the organizer and a request for a different room than the one named by the token. The proof hook runs before focus IQ forwarding. The main-room hooks require a matching focus request to create the synthetic room and assign distinct affiliations to the two test identities when admitted.

The optional `pnpm test:conference --with-bridge` scenario uses pinned conference coordinator and media bridge images and loopback UDP port 10000. It checks that two independent browser contexts join as organizer and participant, disables peer-to-peer mode, and verifies inbound synthetic audio and decoded video through the bridge. Cross-network media, TURN relay and browser compatibility checks remain release requirements.

Use this fixture only for local development. Production admission still requires an application-backed authorization lease, connection binding, durable lobby state, confirmed revocation, and end-to-end verification. The standard CharMeet Compose deployment runs without this proof stack.
