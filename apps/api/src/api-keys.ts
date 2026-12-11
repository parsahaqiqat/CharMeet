import { createHash, randomBytes } from 'node:crypto'
import type { FastifyRequest } from 'fastify'
import type { PoolClient } from 'pg'
import { audit, db, transaction } from './db'
import { denied, signIn } from './input'
import { createMeeting } from './meetings'
import type { MeetingInput } from '../../../packages/contracts/meetings'

type KeyOwner = { id: string; policy_version: number; session_id: string }
const digest = (token: string) => createHash('sha256').update(token).digest('hex')

export async function createApiKey(owner: KeyOwner, name: string) {
  const token = 'cmk_' + randomBytes(32).toString('base64url')
  const result = await transaction(async connection => {
    const { rows: [user] } = await connection.query<{ id: string; policy_version: number }>(`
      SELECT u.id,u.policy_version FROM users u JOIN sessions s ON s.user_id=u.id
      WHERE u.id=$1 AND s.id=$2 AND u.status='active' AND NOT u.must_change_password
        AND u.can_create_meetings AND s.revoked_at IS NULL AND s.expires_at>now()
        AND s.last_seen_at>now()-interval '30 minutes' AND s.policy_version=u.policy_version
        AND u.policy_version=$3 AND (u.mfa_secret IS NULL OR s.mfa_verified)
      FOR UPDATE OF u FOR SHARE OF s`, [owner.id, owner.session_id, owner.policy_version])
    if (!user) throw denied()
    const { rows: [key] } = await connection.query<{ id: string; name: string; createdAt: Date }>(`
      INSERT INTO api_keys(user_id,name,digest,policy_version) VALUES ($1,$2,$3,$4)
      RETURNING id,name,created_at AS "createdAt"`, [user.id, name, digest(token), user.policy_version])
    await audit(connection, user.id, 'api-key.create', key!.id)
    return key
  })
  return { key: result, token }
}

export async function listApiKeys(user: string, version: number) {
  const { rows } = await db.query(`
    SELECT id,name,created_at AS "createdAt" FROM api_keys
    WHERE user_id=$1 AND policy_version=$2 AND revoked_at IS NULL ORDER BY created_at DESC,id DESC`, [user, version])
  return { keys: rows }
}

export async function revokeApiKey(user: string, id: string) {
  await transaction(async connection => {
    const result = await connection.query('UPDATE api_keys SET revoked_at=now() WHERE id=$1 AND user_id=$2 AND revoked_at IS NULL', [id, user])
    if (result.rowCount) await audit(connection, user, 'api-key.revoke', id)
  })
  return { ok: true }
}

export async function createApiMeeting(request: FastifyRequest, input: MeetingInput) {
  const token = /^Bearer (cmk_[A-Za-z0-9_-]{43})$/.exec(request.headers.authorization ?? '')?.[1]
  if (!token) throw signIn()
  const tokenDigest = digest(token)
  const { rows: [key] } = await db.query<{ user_id: string }>(`
    SELECT k.user_id FROM api_keys k JOIN users u ON u.id=k.user_id
    WHERE k.digest=$1 AND k.revoked_at IS NULL AND u.status='active'
      AND NOT u.must_change_password AND u.can_create_meetings AND k.policy_version=u.policy_version`, [tokenDigest])
  if (!key) throw signIn()
  const authorize = async (connection: PoolClient) => {
    const result = await connection.query(`
      SELECT u.id FROM users u JOIN api_keys k ON k.user_id=u.id
      WHERE k.digest=$1 AND k.revoked_at IS NULL AND u.status='active'
        AND NOT u.must_change_password AND u.can_create_meetings AND k.policy_version=u.policy_version
      FOR UPDATE OF u FOR SHARE OF k`, [tokenDigest])
    if (!result.rowCount) throw denied()
  }
  return createMeeting(key.user_id, input, authorize)
}
