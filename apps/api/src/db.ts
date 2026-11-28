import { readFileSync } from 'node:fs'
import pg, { type PoolClient } from 'pg'

export function secret(name: string) {
  const filename = process.env[`${name}_FILE`]
  const value = filename ? readFileSync(filename, 'utf8').trimEnd() : process.env[name]
  if (!value) throw new Error(`Missing ${name}`)
  return value
}

export const db = new pg.Pool({
  host: process.env.PGHOST ?? 'db',
  port: Number(process.env.PGPORT ?? 5432),
  database: process.env.PGDATABASE ?? 'charmeet',
  user: process.env.PGUSER ?? 'charmeet_app',
  password: secret('PGPASSWORD'),
  statement_timeout: 5000,
  connectionTimeoutMillis: 4000,
  max: 12,
})

export type TransactionGuard = (connection: PoolClient) => Promise<void>

export async function transaction<T>(run: (connection: PoolClient) => Promise<T>) {
  const connection = await db.connect()
  try {
    await connection.query('BEGIN')
    const value = await run(connection)
    await connection.query('COMMIT')
    return value
  } catch (error) {
    await connection.query('ROLLBACK')
    throw error
  } finally {
    connection.release()
  }
}

export async function audit(connection: PoolClient, actor: string | null, action: string, target: string | null) {
  await connection.query('INSERT INTO audit_events(actor_id, action, target_id) VALUES ($1, $2, $3)', [actor, action, target])
}
