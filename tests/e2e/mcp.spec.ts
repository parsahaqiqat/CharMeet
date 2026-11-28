import { createHash, randomBytes } from 'node:crypto'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { UnauthorizedError, type OAuthClientProvider } from '@modelcontextprotocol/sdk/client/auth.js'
import type { OAuthClientInformationMixed, OAuthTokens } from '@modelcontextprotocol/sdk/shared/auth.js'
import { expect, test } from '@playwright/test'
import { Secret, TOTP } from 'otpauth'
import { mcpPermissions, mcpScopes } from '../../packages/contracts/mcp'
import { csrf, origin, prepareWorkspace } from './workspace'

const username = 'mcp-admin-' + randomBytes(4).toString('hex')
const password = 'Test-' + randomBytes(24).toString('base64url')
const resource = new URL('/mcp', origin)
const callback = 'http://127.0.0.1:18789/oauth/callback'
const name = 'CharMeet SDK test ' + username

function oauthClient() {
  let clientInformation: OAuthClientInformationMixed | undefined
  let tokens: OAuthTokens | undefined
  let verifier = ''
  let authorizationUrl: URL | undefined
  const state = randomBytes(24).toString('base64url')
  const provider: OAuthClientProvider = {
    redirectUrl: callback,
    clientMetadata: { client_name: name, redirect_uris: [callback], token_endpoint_auth_method: 'none' },
    state: () => state,
    clientInformation: () => clientInformation,
    saveClientInformation: value => { clientInformation = value },
    tokens: () => tokens,
    saveTokens: value => { tokens = value },
    redirectToAuthorization: url => { authorizationUrl = url },
    saveCodeVerifier: value => { verifier = value },
    codeVerifier: () => verifier,
  }
  return { provider, state, url: () => authorizationUrl! }
}

test.beforeAll(() => prepareWorkspace(username, password))

test('SDK OAuth discovery, account login, selective consent, tool use and revocation', async ({ page, request }) => {
  const anonymous = await request.get(resource.href)
  expect(anonymous.status()).toBe(401)
  expect(anonymous.headers()['www-authenticate']).toContain('/.well-known/oauth-protected-resource/mcp')
  const oauth = oauthClient()
  const client = new Client({ name: 'CharMeet test host', version: '1' })
  const transport = new StreamableHTTPClientTransport(resource, { authProvider: oauth.provider })
  await expect(client.connect(transport)).rejects.toBeInstanceOf(UnauthorizedError)
  const authUrl = oauth.url()
  expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256')

  await page.route(callback + '**', route => route.fulfill({ status: 200, body: 'Callback received' }))
  async function signIn() {
    await expect(page.getByText('Sign in to CharMeet to review this MCP connection request.')).toBeVisible()
    await page.getByLabel('Username').fill(username)
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  }
  await page.goto(authUrl.href)
  await signIn()
  await expect(page.getByRole('heading', { name: 'Connect an MCP client' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Approve selected access' })).toBeDisabled()
  await expect(page.getByText(name, { exact: true })).toBeVisible()
  await expect(page.getByText('Signed in as ' + username, { exact: true })).toBeVisible()
  await expect(page.getByText(callback, { exact: true })).toBeVisible()
  await expect(page.getByRole('checkbox')).toHaveCount(mcpScopes.length)
  for (const label of Object.values(mcpPermissions)) {
    await expect(page.getByRole('checkbox', { name: label, exact: true })).not.toBeChecked()
  }
  const consentUrl = page.url()
  await page.getByLabel('Create meetings', { exact: true }).check()
  await page.getByRole('button', { name: 'Switch account' }).click()
  await signIn()
  await expect(page).toHaveURL(consentUrl)
  await expect(page.getByLabel('Create meetings', { exact: true })).not.toBeChecked()
  const options = Object.fromEntries(new URL(page.url()).searchParams)
  const forged = await page.request.post('/api/v1/mcp/consent', { data: { params: options, scopes: ['meetings:read'], approve: true } })
  expect(forged.status()).toBe(403)
  await page.getByLabel('Read your meetings and links').check()
  await page.getByLabel('Create meetings', { exact: true }).check()
  await page.getByRole('button', { name: 'Approve selected access' }).click()
  await expect(page).toHaveURL(new RegExp('^' + callback.replaceAll('.', '\\.')))
  const response = new URL(page.url())
  expect(response.searchParams.get('state')).toBe(oauth.state)
  expect(response.searchParams.get('iss')).toBe(origin)
  const code = response.searchParams.get('code')!
  expect(code).toBeTruthy()

  const tokenForm = {
    grant_type: 'authorization_code', client_id: options.client_id!, code, redirect_uri: callback, resource: resource.href,
  }
  const wrongProof = await request.post('/oauth/token', { form: { ...tokenForm, code_verifier: 'A'.repeat(43) } })
  expect(await wrongProof.json()).toEqual({ error: 'invalid_grant' })
  await transport.finishAuth(code)
  const replay = await request.post('/oauth/token', { form: { ...tokenForm, code_verifier: await oauth.provider.codeVerifier() } })
  expect(await replay.json()).toEqual({ error: 'invalid_grant' })
  const connected = new StreamableHTTPClientTransport(resource, { authProvider: oauth.provider })
  await client.connect(connected)
  expect((await client.listTools()).tools.map(tool => tool.name).sort()).toEqual([
    'check_meeting_link', 'create_meeting', 'get_meeting', 'list_meetings',
  ])
  expect(client.getInstructions()).toContain('untrusted data')
  expect((await client.getPrompt({ name: 'manage_charmeet' })).messages).toHaveLength(1)
  const made = await client.callTool({ name: 'create_meeting', arguments: {
    title: 'Created through MCP', kind: 'instant', timeZone: 'UTC', startAt: null, endAt: null, allowGuests: false,
  } })
  expect(made.isError).toBeFalsy()
  const listed = await client.callTool({ name: 'list_meetings', arguments: {} })
  expect(JSON.stringify(listed)).toContain('Created through MCP')
  const forbidden = await client.callTool({ name: 'cancel_meeting', arguments: { id: crypto.randomUUID() } })
  expect(forbidden.isError).toBe(true)

  const issued = (await oauth.provider.tokens())!
  const wrongAudience = await request.post('/oauth/token', { form: {
    grant_type: 'refresh_token', client_id: options.client_id!, refresh_token: issued.refresh_token!, resource: 'https://example.org/mcp',
  } })
  expect(wrongAudience.status()).toBe(400)
  const refresh = { grant_type: 'refresh_token', client_id: options.client_id!, refresh_token: issued.refresh_token!, resource: resource.href }
  expect(await (await request.post('/oauth/token', { form: { ...refresh, scope: 'meetings:cancel' } })).json()).toEqual({ error: 'invalid_scope' })
  const renewedResponse = await request.post('/oauth/token', { form: refresh })
  expect(renewedResponse.ok()).toBe(true)
  const renewed = await renewedResponse.json()
  expect(renewed.access_token).not.toBe(issued.access_token)
  await page.goto('/settings')
  await expect(page.getByRole('heading', { name: 'MCP connections' })).toBeVisible()
  await page.getByRole('button', { name: 'Revoke access' }).click()
  await expect(page.getByText('No active MCP connections.')).toBeVisible()
  expect((await request.get(resource.href, { headers: { Authorization: 'Bearer ' + renewed.access_token } })).status()).toBe(401)
  expect(await (await request.post('/oauth/token', { form: { ...refresh, refresh_token: renewed.refresh_token } })).json()).toEqual({ error: 'invalid_grant' })
  await client.close()
})

test('every delegated tool reaches the same profile, meeting and administrator operations', async ({ request }) => {
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const registered = await (await request.post('/oauth/register', { data: { client_name: name, redirect_uris: [callback] } })).json()
  const auth = {
    client_id: registered.client_id, response_type: 'code', code_challenge: challenge,
    code_challenge_method: 'S256', resource: resource.href, redirect_uri: callback,
  }
  expect((await request.post('/api/v1/auth/login', { headers: csrf, data: { username, password } })).ok()).toBe(true)
  const approved = await request.post('/api/v1/mcp/consent', { headers: csrf,
    data: { params: auth, scopes: mcpScopes, approve: true } })
  expect(approved.ok()).toBe(true)
  const callbackUrl = new URL((await approved.json()).redirect)
  const tokens = await (await request.post('/oauth/token', { form: {
    grant_type: 'authorization_code', client_id: auth.client_id, code: callbackUrl.searchParams.get('code')!,
    code_verifier: verifier, redirect_uri: callback, resource: resource.href,
  } })).json()
  const transport = new StreamableHTTPClientTransport(resource, { requestInit: { headers: { Authorization: 'Bearer ' + tokens.access_token } } })
  const client = new Client({ name: 'CharMeet admin scope test', version: '1' })
  await client.connect(transport)
  const exercised = new Set<string>()
  async function call(tool: string, args: Record<string, unknown> = {}) {
    exercised.add(tool)
    const result = await client.callTool({ name: tool, arguments: args })
    expect(result.isError, tool + ': ' + JSON.stringify(result)).toBeFalsy()
    const [{ text }] = result.content as [{ text: string }]
    return JSON.parse(text)
  }
  const profile = await call('get_profile')
  expect(profile.username).toBe(username)
  await call('update_profile', { displayName: 'MCP profile update' })
  expect(await (await request.get('/api/v1/auth/me')).json()).toMatchObject({ account: { displayName: 'MCP profile update' } })
  expect((await call('get_profile')).displayName).toBe('MCP profile update')

  const memberName = username.replace('admin', 'directory')
  const added = await request.post('/api/v1/admin/users', { headers: csrf, data: {
    username: memberName, displayName: memberName, email: memberName + '@example.org', password, role: 'member',
  } })
  expect(added.ok()).toBe(true)
  const { id: memberId } = await added.json()
  expect(JSON.stringify(await call('list_workspace_accounts', { query: memberName }))).toContain(memberName)
  expect(JSON.stringify(await call('search_members', { query: memberName }))).toContain(memberName)
  await call('set_account_status', { id: memberId, status: 'disabled' })
  expect(JSON.stringify(await call('search_members', { query: memberName }))).not.toContain(memberName)
  await call('set_account_status', { id: memberId, status: 'active' })
  await call('set_meeting_creation_permission', { id: memberId, enabled: false })
  expect(JSON.stringify(await call('list_workspace_accounts', { query: memberName }))).toContain('"canCreateMeetings":false')

  const start = Date.now() + 60 * 60 * 1000
  const fields = {
    title: 'MCP scheduled meeting', kind: 'scheduled', allowGuests: false, timeZone: 'UTC',
    startAt: new Date(start).toISOString(), endAt: new Date(start + 30 * 60 * 1000).toISOString(),
  }
  const { id } = await call('create_meeting', fields)
  expect(JSON.stringify(await call('list_meetings'))).toContain(id)
  expect((await call('export_calendar_file', { id })).calendar).toContain('BEGIN:VCALENDAR')
  await call('manage_invitation', { id, userId: memberId, action: 'add' })
  const invited = await call('get_meeting', { id })
  expect(invited.inviteeIds).toContain(memberId)
  expect(await call('list_meeting_members', { id })).toEqual({ members: [{ id: memberId, displayName: memberName }] })
  expect((await client.callTool({ name: 'manage_cohost', arguments: { id, userId: memberId, action: 'add' } })).isError).toBe(true)
  await call('edit_meeting', { ...fields, title: 'MCP edited meeting', id, version: invited.version })
  expect(await call('get_meeting', { id })).toMatchObject({ title: 'MCP edited meeting', inviteeIds: [memberId] })
  await call('manage_invitation', { id, userId: memberId, action: 'remove' })
  await call('manage_cohost', { id, userId: memberId, action: 'add' })
  expect((await call('get_meeting', { id })).cohostIds).toContain(memberId)
  await call('manage_cohost', { id, userId: memberId, action: 'remove' })
  const { slug } = await call('get_meeting', { id })
  expect(JSON.stringify(await call('check_meeting_link', { slug }))).toContain(id)
  await call('rotate_meeting_link', { id })
  expect((await client.callTool({ name: 'check_meeting_link', arguments: { slug } })).isError).toBe(true)
  expect((await call('cancel_meeting', { id })).status).toBe('canceled')
  expect(await call('get_service_status')).toMatchObject({ database: 'ready' })
  expect(JSON.stringify(await call('list_audit_activity'))).toContain('meeting.cancel')
  const policy = await (await request.get('/api/v1/admin/settings')).json()
  expect(await call('get_workspace_policy')).toMatchObject(policy)
  await call('update_workspace_policy', policy)
  expect((await client.listTools()).tools.map(tool => tool.name).sort()).toEqual([...exercised].sort())
  expect(await (await request.get('/api/v1/admin/settings')).json()).toMatchObject({ version: policy.version + 1 })
  expect((await client.callTool({ name: 'update_workspace_policy', arguments: policy })).isError).toBe(true)
  const refresh = { grant_type: 'refresh_token', client_id: auth.client_id,
    refresh_token: tokens.refresh_token, resource: resource.href }
  const narrowedResponse = await request.post('/oauth/token', { form: { ...refresh, scope: 'admin:accounts:manage' } })
  expect(narrowedResponse.ok()).toBe(true)
  const rotated = await narrowedResponse.json()
  expect(rotated.scope).toBe('admin:accounts:manage')
  const narrowed = new Client({ name: 'CharMeet account status only', version: '1' })
  await narrowed.connect(new StreamableHTTPClientTransport(resource, { requestInit: {
    headers: { Authorization: 'Bearer ' + rotated.access_token },
  } }))
  expect((await narrowed.listTools()).tools.map(tool => tool.name)).toEqual(['set_account_status'])
  expect((await narrowed.callTool({ name: 'set_meeting_creation_permission', arguments: { id: memberId, enabled: true } })).isError).toBe(true)
  await narrowed.close()
  expect(await (await request.post('/oauth/token', { form: refresh })).json()).toEqual({ error: 'invalid_grant' })
  expect((await request.get(resource.href, { headers: { Authorization: 'Bearer ' + rotated.access_token } })).status()).toBe(401)

  await client.close()
})

test('consent rejects unregistered redirects and a regular account cannot grant administrator scopes', async ({ request }) => {
  const callbackRegistration = await request.post('/oauth/register', {
    data: { client_name: name, redirect_uris: [callback], token_endpoint_auth_method: 'none' },
  })
  expect(callbackRegistration.status()).toBe(201)
  const registered = await callbackRegistration.json()
  const verifier = randomBytes(32).toString('base64url')
  const auth = {
    client_id: registered.client_id, response_type: 'code',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256', resource: resource.href, redirect_uri: callback,
  }
  const unrelatedRedirect = await request.get('/oauth/authorize', { params: { ...auth, redirect_uri: 'https://example.org/callback' }, maxRedirects: 0 })
  expect(unrelatedRedirect.status()).toBe(400)
  expect(unrelatedRedirect.headers().location).toBeUndefined()
  expect((await request.post('/api/v1/auth/login', { headers: csrf, data: { username, password } })).ok()).toBe(true)
  const ownMeeting = await request.post('/api/v1/meetings', { headers: csrf, data: {
    title: 'Private administrator meeting', kind: 'instant', timeZone: 'UTC',
    startAt: null, endAt: null, allowGuests: false,
  } })
  expect(ownMeeting.ok()).toBe(true)
  const privateId = (await ownMeeting.json()).id
  const member = 'mcp-member-' + randomBytes(4).toString('hex')
  const created = await request.post('/api/v1/admin/users', { headers: csrf, data: {
    username: member, displayName: member, email: member + '@example.org', password, role: 'member',
  } })
  expect(created.ok()).toBe(true)
  const { id: memberId } = await created.json()
  const invited = await request.post('/api/v1/meetings', { headers: csrf, data: {
    title: 'Administrator meeting with invitee', kind: 'instant', timeZone: 'UTC',
    startAt: null, endAt: null, allowGuests: false, inviteeIds: [memberId],
  } })
  expect(invited.ok()).toBe(true)
  const invitedId = (await invited.json()).id
  expect((await request.post('/api/v1/admin/users/' + memberId + '/meeting-creation', {
    headers: csrf, data: { enabled: false },
  })).ok()).toBe(true)
  await request.post('/api/v1/auth/logout', { headers: csrf })
  expect((await request.post('/api/v1/auth/login', { headers: csrf, data: { username: member, password } })).ok()).toBe(true)
  expect((await request.get('/api/v1/mcp/consent', { params: auth })).status()).toBe(403)
  expect((await request.post('/api/v1/auth/password/change', { headers: csrf, data: { current: password, password: password + 'new' } })).ok()).toBe(true)
  const available = await (await request.get('/api/v1/mcp/consent', { params: auth })).json()
  expect(available.scopes).toContain('meetings:read')
  expect(available.scopes).not.toContain('meetings:create')
  const forgedCreation = await request.post('/api/v1/mcp/consent', { headers: csrf, data: {
    params: auth, scopes: ['meetings:create'], approve: true,
  } })
  expect(forgedCreation.status()).toBe(400)
  expect(available.scopes.some((scope: string) => scope.startsWith('admin:'))).toBe(false)
  const forged = await request.post('/api/v1/mcp/consent', { headers: csrf, data: { params: auth, scopes: ['admin:accounts:manage'], approve: true } })
  expect(forged.status()).toBe(400)
  const denied = await (await request.post('/api/v1/mcp/consent', { headers: csrf, data: { params: auth, scopes: [], approve: false } })).json()
  expect(new URL(denied.redirect).searchParams.get('error')).toBe('access_denied')
  const approved = await (await request.post('/api/v1/mcp/consent', { headers: csrf,
    data: { params: auth, scopes: ['meetings:read', 'meeting-members:read', 'meetings:cancel'], approve: true } })).json()
  const tokens = await (await request.post('/oauth/token', { form: {
    grant_type: 'authorization_code', client_id: auth.client_id,
    code: new URL(approved.redirect).searchParams.get('code')!, code_verifier: verifier,
    redirect_uri: callback, resource: resource.href,
  } })).json()
  const client = new Client({ name: 'CharMeet meeting access test', version: '1' })
  await client.connect(new StreamableHTTPClientTransport(resource, { requestInit: {
    headers: { Authorization: 'Bearer ' + tokens.access_token },
  } }))
  expect((await client.callTool({ name: 'get_meeting', arguments: { id: privateId } })).isError).toBe(true)
  expect(JSON.stringify(await client.callTool({ name: 'list_meetings', arguments: {} }))).not.toContain(privateId)
  expect((await client.callTool({ name: 'get_meeting', arguments: { id: invitedId } })).isError).toBeFalsy()
  expect((await client.callTool({ name: 'list_meeting_members', arguments: { id: invitedId } })).isError).toBe(true)
  expect((await client.callTool({ name: 'cancel_meeting', arguments: { id: invitedId } })).isError).toBe(true)
  await client.close()
  await request.post('/api/v1/auth/password/change', { headers: csrf,
    data: { current: password + 'new', password: password + 'newer' } })
  expect((await request.get(resource.href, { headers: { Authorization: 'Bearer ' + tokens.access_token } })).status()).toBe(401)

})

test('Persian mobile sign-in requires configured MFA before showing the requested permission', async ({ page, request }) => {
  expect((await request.post('/api/v1/auth/login', { headers: csrf, data: { username, password } })).ok()).toBe(true)
  const { secret } = await (await request.post('/api/v1/auth/mfa/setup', { headers: csrf })).json()
  const authenticator = new TOTP({ secret: Secret.fromBase32(secret) })
  const confirmation = await request.post('/api/v1/auth/mfa/confirm', { headers: csrf, data: { code: authenticator.generate() } })
  expect(confirmation.ok()).toBe(true)
  const { recoveryCodes } = await confirmation.json()
  const { client_id } = await (await request.post('/oauth/register', { data: {
    client_name: name, redirect_uris: [callback],
  } })).json()
  const authorize = new URL('/oauth/authorize', origin)
  authorize.search = new URLSearchParams({
    client_id, response_type: 'code', redirect_uri: callback, code_challenge_method: 'S256',
    code_challenge: randomBytes(32).toString('base64url'), scope: 'profile:read', state: 'persian-mfa',
  }).toString()
  await page.setViewportSize({ width: 360, height: 760 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.route(callback + '**', route => route.fulfill({ status: 200, body: 'Callback received' }))
  await page.goto(authorize.href)
  await page.getByRole('button', { name: 'Language' }).click()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.getByText('برای بررسی درخواست اتصال MCP، وارد چارمیت شوید.')).toBeVisible()
  await page.getByLabel('نام کاربری').fill(username)
  await page.getByLabel('گذرواژه', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'ورود', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'کد تأیید' })).toBeVisible()
  expect((await page.request.get('/api/v1/mcp/consent' + authorize.search)).status()).toBe(401)
  await page.getByLabel('کد تأیید').fill(recoveryCodes[0])
  await page.getByRole('button', { name: 'تأیید و ورود' }).click()
  await expect(page.getByRole('heading', { name: 'اتصال کلاینت MCP' })).toBeVisible()
  await expect(page.getByRole('checkbox')).toHaveCount(1)
  await expect(page.getByLabel('خواندن نمایهٔ شما')).not.toBeChecked()
  await expect(page.getByText(callback, { exact: true })).toHaveAttribute('dir', 'ltr')
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(18, 19, 22)')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  await page.getByRole('button', { name: 'رد دسترسی' }).click()
  await expect(page).toHaveURL(/error=access_denied/)
  expect(new URL(page.url()).searchParams.get('state')).toBe('persian-mfa')
})
