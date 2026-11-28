import { createHash } from 'node:crypto'
import { z } from 'zod'
import type { PoolClient } from 'pg'
import { eligibleMcpScopes, mcpScopes, type McpScope } from '../../../../packages/contracts/mcp'
import { uuid } from '../../../../packages/contracts/meetings'
import { randomToken } from '../auth'
import { audit, db, transaction } from '../db'
import { denied, origin } from '../input'

export const resource = new URL('/mcp', origin).href
const discovery = '/.well-known/oauth-protected-resource/mcp'
export const challengeHeader = `Bearer resource_metadata="${new URL(discovery, origin).href}"`
const digest = (value: string) => createHash('sha256').update(value).digest('hex')
const ttl = 3600
const verifierPattern = /^[A-Za-z0-9._~-]{43,128}$/
const tokenPattern = /^[A-Za-z0-9_-]{43}$/
const scope = z.enum(mcpScopes)
const clientInput = z.object({
  client_name: z.string().trim().min(1).max(100).regex(/^[^\p{C}]+$/u).default('MCP client'),
  redirect_uris: z.array(z.string().max(2048)).min(1).max(4),
  token_endpoint_auth_method: z.literal('none').default('none'),
  grant_types: z.array(z.enum(['authorization_code', 'refresh_token'])).optional(),
  response_types: z.array(z.literal('code')).optional(),
})
const authorization = z.object({
  client_id: uuid, redirect_uri: z.string().max(2048), response_type: z.literal('code'),
  code_challenge: z.string().regex(tokenPattern), code_challenge_method: z.literal('S256'),
  state: z.string().min(1).max(500).optional(), scope: z.string().max(1500).optional(),
  resource: z.literal(resource).optional(),
})
const form = z.discriminatedUnion('grant_type', [
  z.object({ grant_type: z.literal('authorization_code'), client_id: uuid, code: z.string().regex(tokenPattern),
    code_verifier: z.string().regex(verifierPattern), redirect_uri: z.string().max(2048), resource: z.literal(resource).optional() }),
  z.object({ grant_type: z.literal('refresh_token'), client_id: uuid, refresh_token: z.string().regex(tokenPattern),
    scope: z.string().max(1500).optional(), resource: z.literal(resource).optional() }),
])

export class OAuthError extends Error {
  constructor(readonly code: string) { super(code) }
}

function validate<T>(schema: z.ZodType<T>, value: unknown, code = 'invalid_request') {
  const parsed = schema.safeParse(value)
  if (!parsed.success) throw new OAuthError(code)
  return parsed.data
}

function requestedScopes(value: string | undefined) {
  if (!value?.trim()) return null
  return [...new Set(validate(z.array(scope), value.trim().split(/ +/), 'invalid_scope'))]
}

type Client = { id: string; name: string; redirect_uris: string[] }
type Identity = { id: string; role: 'admin' | 'member'; can_create_meetings: boolean; policy_version: number; session_id: string }
type Grant = {
  id: string; client_id: string; user_id: string; scopes: McpScope[]; role: Identity['role']; can_create_meetings: boolean; policy_version: number
}

function allowedRedirect(value: string) {
  try {
    const url = new URL(value)
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (url.username || url.password || url.hash || url.origin === origin || url.href !== value) return false
    return url.protocol === 'https:' || (url.protocol === 'http:' && loopback && Boolean(url.port))
  } catch { return false }
}

export async function registerClient(input: unknown) {
  const { client_name: name, redirect_uris: uris } = validate(clientInput, input, 'invalid_client_metadata')
  const redirects = [...new Set(uris)].sort()
  if (!redirects.every(allowedRedirect)) throw new OAuthError('invalid_redirect_uri')
  const { rows: [client] } = await db.query<Client>(`
    INSERT INTO mcp_clients(name,redirect_uris) VALUES ($1,$2)
    ON CONFLICT(name,redirect_uris) DO UPDATE SET name=excluded.name
    RETURNING id,name,redirect_uris`, [name, redirects])
  return { client_id: client!.id, client_name: name, redirect_uris: redirects,
    token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }
}

export async function authorizationRequest(input: unknown) {
  const params = validate(authorization, input)
  const { rows: [client] } = await db.query<Client>('SELECT id,name,redirect_uris FROM mcp_clients WHERE id=$1', [params.client_id])
  if (!client?.redirect_uris.includes(params.redirect_uri)) throw new OAuthError('invalid_redirect_uri')
  return { params, client, requested: requestedScopes(params.scope) }
}

export async function consentOptions(input: unknown, user: Identity) {
  const { client, requested, params } = await authorizationRequest(input)
  return { name: client.name, redirectUri: params.redirect_uri,
    scopes: eligibleMcpScopes(user.role, user.can_create_meetings).filter(permission => !requested || requested.includes(permission)) }
}

export async function completeConsent(input: unknown, user: Identity, chosen: unknown, approve: boolean) {
  const { params, client, requested } = await authorizationRequest(input)
  const target = new URL(params.redirect_uri)
  target.searchParams.delete('code')
  target.searchParams.delete('error')
  if (params.state) target.searchParams.set('state', params.state)
  else target.searchParams.delete('state')
  target.searchParams.set('iss', origin)
  if (!approve) {
    target.searchParams.set('error', 'access_denied')
    return target.href
  }
  const selection = [...new Set(validate(z.array(scope).min(1).max(mcpScopes.length), chosen, 'invalid_scope'))]
  const code = randomToken()
  await transaction(async connection => {
    const { rows: [active] } = await connection.query<Identity>(`
      SELECT u.id,u.role,u.can_create_meetings,u.policy_version FROM users u JOIN sessions s ON s.user_id=u.id
      WHERE u.id=$1 AND u.policy_version=$2 AND u.status='active' AND NOT u.must_change_password
        AND s.id=$3 AND s.revoked_at IS NULL AND s.expires_at>now() AND s.last_seen_at>now()-interval '30 minutes'
        AND s.policy_version=u.policy_version AND (u.mfa_secret IS NULL OR s.mfa_verified)
      FOR SHARE OF u,s`, [user.id, user.policy_version, user.session_id])
    if (!active) throw new OAuthError('access_denied')
    const allowed = eligibleMcpScopes(active.role, active.can_create_meetings)
    if (selection.some(permission => !allowed.includes(permission) || (requested && !requested.includes(permission)))) {
      throw new OAuthError('invalid_scope')
    }
    const { rows: [grant] } = await connection.query<{ id: string }>(`
      INSERT INTO mcp_grants(client_id,user_id,policy_version,resource,scopes)
      VALUES ($1,$2,$3,$4,$5) RETURNING id`, [client.id, active.id, active.policy_version, resource, selection])
    await connection.query('INSERT INTO mcp_codes(digest,grant_id,redirect_uri,challenge) VALUES ($1,$2,$3,$4)',
      [digest(code), grant!.id, params.redirect_uri, params.code_challenge])
    await audit(connection, active.id, 'mcp.connection-approved', grant!.id)
  })
  target.searchParams.set('code', code)
  return target.href
}

const activeGrant = `g.resource=$2 AND g.revoked_at IS NULL AND g.expires_at>now()
  AND u.status='active' AND NOT u.must_change_password AND g.policy_version=u.policy_version`

async function mint(connection: PoolClient, id: string, scopes: McpScope[]) {
  const access = randomToken()
  const refresh = randomToken()
  await connection.query(`
    INSERT INTO mcp_tokens(grant_id,access_digest,refresh_digest,access_expires_at)
    VALUES ($1,$2,$3,now()+make_interval(secs => $4)) ON CONFLICT(grant_id) DO UPDATE
    SET access_digest=excluded.access_digest,refresh_digest=excluded.refresh_digest,access_expires_at=excluded.access_expires_at`,
  [id, digest(access), digest(refresh), ttl])
  return { access_token: access, refresh_token: refresh, token_type: 'Bearer', expires_in: ttl, scope: scopes.join(' ') }
}

export async function exchangeToken(body: unknown) {
  const input = validate(form, body)
  const result = await transaction(async connection => {
    if (input.grant_type === 'authorization_code') {
      const proof = createHash('sha256').update(input.code_verifier).digest('base64url')
      const { rows: [grant] } = await connection.query<Grant>(`
        DELETE FROM mcp_codes c USING mcp_grants g, users u WHERE c.grant_id=g.id AND g.user_id=u.id
          AND c.digest=$1 AND ${activeGrant} AND g.client_id=$3 AND c.redirect_uri=$4 AND c.challenge=$5
          AND c.expires_at>now() RETURNING g.id,g.scopes`,
      [digest(input.code), resource, input.client_id, input.redirect_uri, proof])
      if (!grant) throw new OAuthError('invalid_grant')
      return mint(connection, grant.id, grant.scopes)
    }
    const refreshDigest = digest(input.refresh_token)
    const { rows: [grant] } = await connection.query<Grant>(`
      SELECT g.id,g.scopes FROM mcp_tokens t JOIN mcp_grants g ON t.grant_id=g.id JOIN users u ON g.user_id=u.id
      WHERE t.refresh_digest=$1 AND ${activeGrant} AND g.client_id=$3 FOR UPDATE OF g,t`,
    [refreshDigest, resource, input.client_id])
    if (!grant) {
      const { rows: [replayed] } = await connection.query<{ id: string; user_id: string }>(`
        UPDATE mcp_grants g SET revoked_at=now() FROM mcp_refresh_history h
        WHERE h.digest=$1 AND h.grant_id=g.id AND g.resource=$2 AND g.client_id=$3
          AND g.revoked_at IS NULL AND g.expires_at>now() RETURNING g.id,g.user_id`,
      [refreshDigest, resource, input.client_id])
      if (replayed) await audit(connection, replayed.user_id, 'mcp.refresh-reuse', replayed.id)
      return null
    }
    const requested = requestedScopes(input.scope)
    if (requested?.some(permission => !grant.scopes.includes(permission))) throw new OAuthError('invalid_scope')
    const scopes = requested ?? grant.scopes
    await connection.query('INSERT INTO mcp_refresh_history(digest,grant_id) VALUES ($1,$2)', [refreshDigest, grant.id])
    if (requested) await connection.query('UPDATE mcp_grants SET scopes=$2 WHERE id=$1', [grant.id, scopes])
    return mint(connection, grant.id, scopes)
  })
  if (!result) throw new OAuthError('invalid_grant')
  return result
}

export async function authenticateMcp(header: string | undefined) {
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(header ?? '')?.[1]
  if (!token) return null
  const { rows: [grant] } = await db.query<Grant>(`
    SELECT g.id,g.client_id,g.user_id,g.scopes,u.role,u.can_create_meetings,u.policy_version
    FROM mcp_tokens t JOIN mcp_grants g ON t.grant_id=g.id JOIN users u ON g.user_id=u.id
    WHERE t.access_digest=$1 AND ${activeGrant} AND t.access_expires_at>now()`, [digest(token), resource])
  if (!grant) return null
  const allowed = eligibleMcpScopes(grant.role, grant.can_create_meetings)
  return { ...grant, accessDigest: digest(token), scopes: grant.scopes.filter(permission => allowed.includes(permission)) }
}

export type McpAuthorization = NonNullable<Awaited<ReturnType<typeof authenticateMcp>>>

export async function authorizeMcpWrite(connection: PoolClient, grant: McpAuthorization, permission: McpScope) {
  const { rowCount } = await connection.query(`
    SELECT u.id FROM mcp_tokens t JOIN mcp_grants g ON t.grant_id=g.id JOIN users u ON g.user_id=u.id
    WHERE t.access_digest=$1 AND ${activeGrant} AND t.access_expires_at>now()
      AND g.id=$3 AND u.id=$4 AND $5=ANY(g.scopes)
      AND ($5<>'meetings:create' OR u.can_create_meetings)
    FOR UPDATE OF u FOR SHARE OF g,t`, [grant.accessDigest, resource, grant.id, grant.user_id, permission])
  if (!rowCount) throw denied()
}

export async function listConnections(user: Identity) {
  const { rows } = await db.query(`
    SELECT g.id,c.name,g.scopes,g.created_at AS "createdAt",g.expires_at AS "expiresAt"
    FROM mcp_grants g JOIN mcp_clients c ON c.id=g.client_id JOIN mcp_tokens t ON t.grant_id=g.id
    WHERE g.user_id=$1 AND g.policy_version=$2 AND g.resource=$3 AND g.revoked_at IS NULL AND g.expires_at>now()
    ORDER BY g.created_at DESC,g.id DESC`, [user.id, user.policy_version, resource])
  return { connections: rows }
}

export async function revokeConnection(user: string, id: string) {
  await transaction(async connection => {
    const revoked = await connection.query('UPDATE mcp_grants SET revoked_at=now() WHERE user_id=$1 AND id=$2 AND revoked_at IS NULL', [user, id])
    if (revoked.rowCount) await audit(connection, user, 'mcp.connection-revoked', id)
  })
  return { ok: true }
}

export function resourceMetadata() {
  return { resource, authorization_servers: [origin], resource_name: 'CharMeet', bearer_methods_supported: ['header'], scopes_supported: mcpScopes }
}

export function authorizationMetadata() {
  return {
    issuer: origin, authorization_endpoint: origin + '/oauth/authorize', token_endpoint: origin + '/oauth/token',
    registration_endpoint: origin + '/oauth/register', scopes_supported: mcpScopes, response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'], token_endpoint_auth_methods_supported: ['none'],
    code_challenge_methods_supported: ['S256'], authorization_response_iss_parameter_supported: true,
  }
}
