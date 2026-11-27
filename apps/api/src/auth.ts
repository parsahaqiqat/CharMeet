import { BadRequestException, ConflictException, NotFoundException, UnauthorizedException } from '@nestjs/common'
import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { Secret, TOTP } from 'otpauth'
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { PoolClient } from 'pg'
import type { Account, ManagedAccount } from '../../../packages/contracts/meetings'
import { audit, db, secret, transaction } from './db'
import { cookie, cookieName, cookieOptions, denied, isUniqueConflict, signIn } from './input'

type User = {
  id: string
  username: string
  display_name: string
  email: string
  role: Account['role']
  status: ManagedAccount['status']
  must_change_password: boolean
  password_hash: string
  mfa_secret: string | null
  mfa_last_step: string | null
  policy_version: number
  can_create_meetings: boolean
}
type Session = User & { session_id: string; mfa_verified: boolean }
const sessionDuration = 12 * 60 * 60
const derive = promisify(scrypt)
const key = Buffer.from(secret('CHARMEET_MFA_KEY'), 'hex')
if (key.length !== 32) throw new Error('Invalid MFA encryption key')

export const randomToken = () => randomBytes(32).toString('base64url')
const digest = (value: string) => createHash('sha256').update(value).digest('hex')
const invalidLogin = () => new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'The credentials were not accepted.' })

async function passwordHash(value: string, salt = randomBytes(16).toString('hex')) {
  const hash = await derive(value, salt, 64) as Buffer
  return `${salt}:${hash.toString('hex')}`
}

async function verify(value: string, saved?: string) {
  const fallback = `${'0'.repeat(32)}:${'0'.repeat(128)}`
  const reference = saved ?? fallback
  const calculated = await passwordHash(value, reference.split(':')[0])
  return timingSafeEqual(Buffer.from(calculated), Buffer.from(reference)) && Boolean(saved)
}

function encryption(value: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64url')
}

function decryption(value: string) {
  const parts = Buffer.from(value, 'base64url')
  const decipher = createDecipheriv('aes-256-gcm', key, parts.subarray(0, 12))
  decipher.setAuthTag(parts.subarray(12, 28))
  return Buffer.concat([decipher.update(parts.subarray(28)), decipher.final()]).toString('utf8')
}

function totp(value: string, label?: string) {
  return new TOTP({ issuer: 'CharMeet', label, secret: Secret.fromBase32(value) })
}

function timestep(value: string, code: string, last: string | null) {
  if (!/^\d{6}$/.test(code)) return null
  const timestamp = Date.now()
  const offset = totp(value).validate({ token: code, timestamp, window: 1 })
  const counter = Math.floor(timestamp / 30000) + (offset ?? 0)
  return offset === null || (last !== null && counter <= Number(last)) ? null : counter
}

export function toAccount(user: User): Account {
  return {
    id: user.id, displayName: user.display_name, username: user.username, role: user.role, canCreateMeetings: user.can_create_meetings,
    nextStep: user.must_change_password ? 'change-password' : user.role === 'admin' && !user.mfa_secret ? 'setup-mfa' : null,
  }
}

function toManagedAccount(user: User): ManagedAccount {
  return { id: user.id, displayName: user.display_name, username: user.username, role: user.role, canCreateMeetings: user.can_create_meetings, email: user.email, status: user.status }
}

async function createSession(connection: PoolClient, user: User, verified: boolean) {
  const token = randomToken()
  await connection.query("INSERT INTO sessions(token_hash, user_id, policy_version, mfa_verified, expires_at) VALUES ($1,$2,$3,$4,now() + make_interval(secs => $5))", [digest(token), user.id, user.policy_version, verified, sessionDuration])
  return token
}

function setSession(reply: FastifyReply, token: string) {
  reply.setCookie(cookieName('session'), token, { ...cookieOptions, maxAge: sessionDuration })
}

export async function lookupSession(request: FastifyRequest) {
  const token = cookie(request, 'session')
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null
  const result = await db.query<Session>(`
    SELECT u.*, s.id AS session_id, s.mfa_verified FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>now()
      AND u.status='active' AND u.policy_version=s.policy_version AND (u.mfa_secret IS NULL OR s.mfa_verified)`, [digest(token)])
  return result.rows[0] ?? null
}

export async function requireSession(request: FastifyRequest, allowSetup = false) {
  const session = await lookupSession(request)
  if (!session) throw signIn()
  if (!allowSetup && toAccount(session).nextStep) throw denied()
  return session
}

export async function requireAdmin(request: FastifyRequest) {
  const session = await requireSession(request)
  if (session.role !== 'admin' || !session.mfa_verified) throw denied()
  return session
}

export async function login(value: { username: string; password: string }, reply: FastifyReply) {
  const candidate = (await db.query<User>('SELECT * FROM users WHERE username=$1', [value.username])).rows[0]
  if (!await verify(value.password, candidate?.password_hash) || candidate?.status !== 'active') throw invalidLogin()
  const result = await transaction(async connection => {
    const current = (await connection.query<User>('SELECT * FROM users WHERE id=$1 FOR UPDATE', [candidate.id])).rows[0]
    if (!current || current.status !== 'active' || current.password_hash !== candidate.password_hash) throw invalidLogin()
    if (current.mfa_secret) {
      const token = randomToken()
      await connection.query("DELETE FROM mfa_challenges WHERE expires_at < now()")
      await connection.query("INSERT INTO mfa_challenges VALUES ($1,$2,$3,now()+interval '5 minutes')", [digest(token), current.id, current.policy_version])
      return { challenge: token } as const
    }
    return { account: toAccount(current), token: await createSession(connection, current, false) } as const
  })
  if ('challenge' in result) {
    reply.setCookie(cookieName('challenge'), result.challenge!, { ...cookieOptions, maxAge: 300 })
    return { mfaRequired: true }
  }
  setSession(reply, result.token)
  return { account: result.account }
}

export async function finishLogin(request: FastifyRequest, reply: FastifyReply, code: string) {
  const challenge = cookie(request, 'challenge')
  if (!challenge) throw invalidLogin()
  const result = await transaction(async connection => {
    const challengeHash = digest(challenge)
    const user = (await connection.query<User>(`
      SELECT u.* FROM mfa_challenges c JOIN users u ON u.id=c.user_id
      WHERE c.token_hash=$1 AND c.expires_at>now() AND c.policy_version=u.policy_version AND u.status='active' FOR UPDATE OF u`, [challengeHash])).rows[0]
    if (!user?.mfa_secret) throw invalidLogin()
    const consumed = await connection.query('DELETE FROM mfa_challenges WHERE token_hash=$1 AND expires_at>now()', [challengeHash])
    if (consumed.rowCount !== 1) throw invalidLogin()
    const step = timestep(decryption(user.mfa_secret), code, user.mfa_last_step)
    if (step !== null) await connection.query('UPDATE users SET mfa_last_step=$2 WHERE id=$1', [user.id, step])
    else {
      const recovery = await connection.query('UPDATE recovery_codes SET used_at=now() WHERE user_id=$1 AND code_hash=$2 AND used_at IS NULL', [user.id, digest(code.toUpperCase())])
      if (recovery.rowCount !== 1) throw invalidLogin()
      await audit(connection, user.id, 'account.recovery-code', user.id)
    }
    return { account: toAccount(user), token: await createSession(connection, user, true) }
  })
  reply.clearCookie(cookieName('challenge'), cookieOptions)
  setSession(reply, result.token)
  return { account: result.account }
}

export async function logout(request: FastifyRequest, reply: FastifyReply) {
  const token = cookie(request, 'session')
  if (token) await db.query('UPDATE sessions SET revoked_at=now() WHERE token_hash=$1 AND revoked_at IS NULL', [digest(token)])
  reply.clearCookie(cookieName('session'), cookieOptions)
  reply.clearCookie(cookieName('challenge'), cookieOptions)
  return { ok: true }
}

export async function changePassword(session: Session, current: string, next: string, reply: FastifyReply) {
  if (current === next || !await verify(current, session.password_hash)) throw new BadRequestException('Choose a new password and verify your current password.')
  const hash = await passwordHash(next)
  const result = await transaction(async connection => {
    const user = (await connection.query<User>(`
      UPDATE users SET password_hash=$2, must_change_password=false, policy_version=policy_version+1
      WHERE id=$1 AND policy_version=$3 AND status='active' RETURNING *`, [session.id, hash, session.policy_version])).rows[0]
    if (!user) throw signIn()
    await connection.query('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [user.id])
    await audit(connection, user.id, 'account.password-change', user.id)
    return { account: toAccount(user), token: await createSession(connection, user, session.mfa_verified) }
  })
  setSession(reply, result.token)
  return { account: result.account }
}

export async function setupMfa(session: Session) {
  if (session.must_change_password || session.mfa_secret) throw denied()
  const value = new Secret({ size: 20 }).base32
  await db.query(`INSERT INTO mfa_enrollments VALUES ($1,$2,now()+interval '10 minutes')
    ON CONFLICT(session_id) DO UPDATE SET secret=excluded.secret,expires_at=excluded.expires_at`, [session.session_id, encryption(value)])
  return { secret: value, uri: totp(value, session.username).toString() }
}

export async function confirmMfa(session: Session, code: string, reply: FastifyReply) {
  if (session.must_change_password || session.mfa_secret) throw denied()
  const result = await transaction(async connection => {
    const user = (await connection.query<User>('SELECT * FROM users WHERE id=$1 FOR UPDATE', [session.id])).rows[0]
    if (!user || user.status !== 'active' || user.policy_version !== session.policy_version || user.mfa_secret) throw denied()
    const pending = (await connection.query<{ secret: string }>('SELECT secret FROM mfa_enrollments WHERE session_id=$1 AND expires_at>now() FOR UPDATE', [session.session_id])).rows[0]
    if (!pending) throw new BadRequestException('The authenticator setup expired.')
    const step = timestep(decryption(pending.secret), code, null)
    if (step == null) throw new BadRequestException('The authenticator code is invalid or setup expired.')
    const updated = (await connection.query<User>('UPDATE users SET mfa_secret=$2,mfa_last_step=$3,policy_version=policy_version+1 WHERE id=$1 RETURNING *', [user.id, pending.secret, step])).rows[0]!
    await connection.query('DELETE FROM mfa_enrollments WHERE session_id IN (SELECT id FROM sessions WHERE user_id=$1)', [user.id])
    await connection.query('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [user.id])
    const recoveryCodes = Array.from({ length: 10 }, () => randomBytes(8).toString('hex').toUpperCase())
    await connection.query('INSERT INTO recovery_codes (user_id,code_hash) SELECT $1,unnest($2::text[])', [user.id, recoveryCodes.map(digest)])
    await audit(connection, user.id, 'account.mfa-enable', user.id)
    return { recoveryCodes, account: toAccount(updated), token: await createSession(connection, updated, true) }
  })
  setSession(reply, result.token)
  return { recoveryCodes: result.recoveryCodes, account: result.account }
}

export async function listSessions(session: Session) {
  const { rows } = await db.query(`SELECT id, created_at AS "createdAt", expires_at AS "expiresAt", id=$2 AS current
    FROM sessions WHERE user_id=$1 AND revoked_at IS NULL AND expires_at>now() ORDER BY created_at DESC LIMIT 100`, [session.id, session.session_id])
  return rows
}

export async function revokeSession(session: Session, id: string, reply: FastifyReply) {
  const result = await db.query('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND id=$2 AND revoked_at IS NULL', [session.id, id])
  if (!result.rowCount) throw new NotFoundException()
  if (id === session.session_id) reply.clearCookie(cookieName('session'), cookieOptions)
  return { ok: true }
}

export async function lockAdmin(connection: PoolClient, actor: string | null) {
  await connection.query("SELECT pg_advisory_xact_lock(hashtext('charmeet:account-administration'))")
  if (actor) {
    const result = await connection.query("SELECT id FROM users WHERE id=$1 AND role='admin' AND status='active' AND mfa_secret IS NOT NULL FOR UPDATE", [actor])
    if (!result.rowCount) throw denied()
  }
}

export async function changeProfile(session: Session, displayName: string) {
  return transaction(async connection => {
    const { rows: [changed] } = await connection.query<User>(`
      UPDATE users SET display_name=$2 WHERE id=$1 AND status='active' AND policy_version=$3 RETURNING *`,
      [session.id, displayName, session.policy_version])
    if (!changed) throw signIn()
    await audit(connection, session.id, 'account.profile-update', session.id)
    return { account: toAccount(changed) }
  })
}

export async function createAccount(value: { username: string; email: string; displayName: string; password: string; role: Account['role'] }, actor: string | null, bootstrap = false) {
  const hashed = await passwordHash(value.password)
  try {
    return await transaction(async connection => {
      await lockAdmin(connection, actor)
      const user = (await connection.query<User>('INSERT INTO users(username,email,display_name,password_hash,role,must_change_password) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *', [value.username, value.email, value.displayName, hashed, value.role, !bootstrap])).rows[0]!
      await audit(connection, actor, bootstrap ? 'operator.account-create' : 'admin.account-create', user.id)
      return toManagedAccount(user)
    })
  } catch (error) {
    if (isUniqueConflict(error)) throw new ConflictException('That username or email is already in use.')
    throw error
  }
}

export async function managedAccounts(after: string | null) {
  const { rows } = await db.query<User>('SELECT * FROM users WHERE ($1::uuid IS NULL OR id>$1) ORDER BY id LIMIT 51', [after])
  const accounts = rows.slice(0, 50).map(toManagedAccount)
  return { accounts, next: rows.length > 50 ? accounts.at(-1)!.id : null }
}

export async function setAccountStatus(actor: string, id: string, status: User['status']) {
  return transaction(async connection => {
    await lockAdmin(connection, actor)
    const user = (await connection.query<User>('SELECT * FROM users WHERE id=$1 FOR UPDATE', [id])).rows[0]
    if (!user) throw new NotFoundException()
    if (user.status === status) return toManagedAccount(user)
    if (user.role === 'admin' && status === 'disabled') {
      const active = await connection.query("SELECT 1 FROM users WHERE id<>$1 AND role='admin' AND status='active' LIMIT 1", [id])
      if (!active.rowCount) throw new ConflictException('Keep at least one active administrator.')
    }
    const changed = (await connection.query<User>('UPDATE users SET status=$2,policy_version=policy_version+1 WHERE id=$1 RETURNING *', [id, status])).rows[0]!
    await connection.query('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [id])
    await audit(connection, actor, `admin.account-${status}`, id)
    return toManagedAccount(changed)
  })
}

export async function setCreationPermission(actor: string, id: string, enabled: boolean) {
  return transaction(async connection => {
    await lockAdmin(connection, actor)
    const { rows: [changed] } = await connection.query<User>(`
      UPDATE users SET can_create_meetings=$2,policy_version=policy_version+1
      WHERE id=$1 AND can_create_meetings<>$2 RETURNING *`, [id, enabled])
    if (!changed) {
      const { rows: [current] } = await connection.query<User>('SELECT * FROM users WHERE id=$1', [id])
      if (!current) throw new NotFoundException()
      return toManagedAccount(current)
    }
    await connection.query('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [id])
    await audit(connection, actor, enabled ? 'admin.meeting-create-grant' : 'admin.meeting-create-revoke', id)
    return toManagedAccount(changed)
  })
}

export async function resetAccountPassword(actor: string | null, id: string, value: string) {
  const hashed = await passwordHash(value)
  return transaction(async connection => {
    await lockAdmin(connection, actor)
    const user = (await connection.query<User>('UPDATE users SET password_hash=$2,must_change_password=true,policy_version=policy_version+1 WHERE id=$1 RETURNING *', [id, hashed])).rows[0]
    if (!user) throw new NotFoundException()
    await connection.query('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [id])
    await audit(connection, actor, 'account.password-reset', id)
    return toManagedAccount(user)
  })
}
