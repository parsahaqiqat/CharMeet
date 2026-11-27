#!/bin/sh
set -eu
umask 077

fail() { printf '%s\n' "$*" >&2; exit 1; }

exec 9>/secrets/db/.bootstrap.lock
flock -x 9

if [ -n "$(find /db -mindepth 1 -maxdepth 1 -print -quit)" ]; then
  for file in /secrets/db/admin /secrets/db/app /secrets/db/migrate /secrets/api/app /secrets/api/mfa /secrets/migrate/migrate; do
    [ -s "$file" ] || fail 'Existing PostgreSQL data requires its original secret volumes. Restore them before starting.'
  done
fi

ensure() {
  file=$1
  uid=$2
  source=${3:-}
  if [ ! -e "$file" ]; then
    temporary=$(mktemp "${file}.XXXXXX")
    if [ -n "$source" ]; then
      cat "$source" > "$temporary"
    else
      od -An -N32 -tx1 /dev/urandom | tr -d ' \n' > "$temporary"
    fi
    mv "$temporary" "$file"
  fi
  grep -Eq '^[0-9a-f]{64}$' "$file" || fail 'A CharMeet secret is malformed. Restore the original secret volume.'
  if [ -n "$source" ]; then
    cmp -s "$file" "$source" || fail 'A CharMeet database credential pair does not match.'
  fi
  chown "$uid" "$file"
  chmod 0400 "$file"
}

ensure /secrets/db/admin 70
ensure /secrets/db/app 70
ensure /secrets/db/migrate 70
ensure /secrets/api/app 1000 /secrets/db/app
ensure /secrets/api/mfa 1000
ensure /secrets/migrate/migrate 1000 /secrets/db/migrate
