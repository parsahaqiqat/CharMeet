CREATE TABLE mcp_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  redirect_uris text[] NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (name, redirect_uris)
);

CREATE TABLE mcp_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES mcp_clients(id),
  user_id uuid NOT NULL REFERENCES users(id),
  policy_version integer NOT NULL,
  resource text NOT NULL,
  scopes text[] NOT NULL CHECK (cardinality(scopes) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now()+interval '30 days'),
  revoked_at timestamptz
);
CREATE INDEX mcp_grants_owner ON mcp_grants(user_id, created_at DESC);

CREATE TABLE mcp_codes (
  digest text PRIMARY KEY,
  grant_id uuid NOT NULL UNIQUE REFERENCES mcp_grants(id),
  redirect_uri text NOT NULL,
  challenge text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT (now()+interval '2 minutes')
);
CREATE INDEX mcp_codes_expiry ON mcp_codes(expires_at);

CREATE TABLE mcp_tokens (
  grant_id uuid PRIMARY KEY REFERENCES mcp_grants(id),
  access_digest text NOT NULL UNIQUE,
  refresh_digest text NOT NULL UNIQUE,
  access_expires_at timestamptz NOT NULL
);

CREATE TABLE mcp_refresh_history (
  digest text PRIMARY KEY,
  grant_id uuid NOT NULL REFERENCES mcp_grants(id)
);
