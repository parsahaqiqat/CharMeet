import { readdir, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { db, transaction } from './db'

try {
  await transaction(async connection => {
    await connection.query("SELECT pg_advisory_xact_lock(hashtext('charmeet:migrations'))")
    await connection.query('CREATE TABLE IF NOT EXISTS schema_migrations(version text PRIMARY KEY, checksum text NOT NULL)')
    const applied = new Map((await connection.query<{ version: string; checksum: string }>('SELECT version, checksum FROM schema_migrations')).rows.map(row => [row.version, row.checksum]))
    const files = (await readdir('packages/db')).filter(file => /^\d+_.*\.sql$/.test(file)).sort()
    if ([...applied.keys()].some(version => !files.includes(version))) throw new Error('Database is newer than this build')
    for (const version of files) {
      const sql = await readFile(`packages/db/${version}`, 'utf8')
      const checksum = createHash('sha256').update(sql).digest('hex')
      if (applied.has(version) && applied.get(version) !== checksum) throw new Error(`Migration was modified: ${version}`)
      if (applied.has(version)) continue
      await connection.query(sql)
      await connection.query('INSERT INTO schema_migrations VALUES ($1, $2)', [version, checksum])
    }
    await connection.query('GRANT SELECT ON schema_migrations TO charmeet_app')
    await connection.query('GRANT SELECT, INSERT, UPDATE ON users, sessions, mfa_enrollments, recovery_codes, meeting_occurrences, meetings, meeting_members TO charmeet_app')
    await connection.query('GRANT SELECT, INSERT, UPDATE, DELETE ON mfa_challenges TO charmeet_app')
    await connection.query('GRANT DELETE ON mfa_enrollments, recovery_codes TO charmeet_app')
    await connection.query('GRANT SELECT, INSERT, UPDATE, DELETE ON login_limits TO charmeet_app')
    await connection.query('GRANT SELECT, UPDATE ON workspace_policy TO charmeet_app')
    await connection.query('GRANT SELECT, INSERT ON audit_events TO charmeet_app')
    await connection.query('GRANT SELECT, INSERT, UPDATE ON mcp_clients, mcp_grants, mcp_tokens TO charmeet_app')
    await connection.query('GRANT SELECT, INSERT, DELETE ON mcp_codes TO charmeet_app')
    await connection.query('GRANT SELECT, INSERT ON mcp_refresh_history TO charmeet_app')
    await connection.query('GRANT SELECT, INSERT, UPDATE ON api_keys TO charmeet_app')
  })
  console.log('Schema is current')
} finally {
  await db.end()
}
