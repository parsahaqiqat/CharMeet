ALTER TABLE users ADD COLUMN can_create_meetings boolean NOT NULL DEFAULT true;

CREATE TABLE workspace_policy (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  allow_guests boolean NOT NULL DEFAULT true,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0)
);
INSERT INTO workspace_policy (singleton) VALUES (true);
