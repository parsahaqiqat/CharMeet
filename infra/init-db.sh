#!/bin/sh
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\set migrate_password `cat /run/charmeet/db/migrate`
\set app_password `cat /run/charmeet/db/app`
CREATE ROLE charmeet_migrate LOGIN PASSWORD :'migrate_password';
CREATE ROLE charmeet_app LOGIN PASSWORD :'app_password';
REVOKE CONNECT ON DATABASE charmeet FROM PUBLIC;
GRANT CONNECT ON DATABASE charmeet TO charmeet_migrate, charmeet_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO charmeet_migrate;
GRANT USAGE ON SCHEMA public TO charmeet_app;
SQL
