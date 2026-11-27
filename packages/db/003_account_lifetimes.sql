ALTER TABLE users ADD COLUMN temporary_password_expires_at timestamptz;
UPDATE users SET temporary_password_expires_at=now()+interval '72 hours' WHERE must_change_password;
ALTER TABLE users ADD CONSTRAINT users_temporary_password_expiry
  CHECK (must_change_password = (temporary_password_expires_at IS NOT NULL));

ALTER TABLE sessions ADD COLUMN last_seen_at timestamptz;
UPDATE sessions SET last_seen_at=created_at;
ALTER TABLE sessions ALTER COLUMN last_seen_at SET DEFAULT now(), ALTER COLUMN last_seen_at SET NOT NULL;

CREATE TABLE login_limits (
  username_hash text PRIMARY KEY,
  expires_at timestamptz NOT NULL,
  attempts smallint NOT NULL CHECK (attempts BETWEEN 1 AND 11)
);
CREATE INDEX login_limits_expiry ON login_limits (expires_at);
