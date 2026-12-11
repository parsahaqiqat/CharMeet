import { randomBytes } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { csrf, origin, prepareWorkspace } from './workspace'

const username = 'api-admin-' + randomBytes(4).toString('hex')
const password = 'Test-' + randomBytes(24).toString('base64url')
const meeting = {
  title: 'API meeting', kind: 'instant', startAt: null, endAt: null, timeZone: 'UTC', allowGuests: false,
}

test.beforeAll(() => prepareWorkspace(username, password))

test('API keys create links only while the owner is authorized', async ({ page, request }) => {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Meeting overview' })).toBeVisible()
  await page.goto('/settings')
  const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'API keys' }) })
  await section.getByLabel('Key name').fill('Automation')
  await section.getByRole('button', { name: 'Create API key' }).click()
  const token = await section.getByLabel('Your new API key').inputValue()
  expect(token).toMatch(/^cmk_[A-Za-z0-9_-]{43}$/)
  const headers = { Authorization: 'Bearer ' + token }
  const created = await request.post('/api/v1/service/meetings', { headers, data: meeting })
  expect(created.status()).toBe(201)
  const result = await created.json()
  const scheduled = await request.post('/api/v1/service/meetings', { headers, data: {
    ...meeting, kind: 'scheduled', startAt: '2099-12-03T10:00:00Z', endAt: '2099-12-03T10:30:00Z',
  } })
  expect(scheduled.status()).toBe(201)
  expect((await scheduled.json()).link).toContain('/m/')
  expect(result.link).toMatch(new RegExp('^' + origin + '/m/'))
  expect((await request.get(result.link)).ok()).toBe(true)
  expect((await request.post('/api/v1/service/meetings', { headers: { ...headers, Origin: 'https://example.org' }, data: meeting })).status()).toBe(403)
  expect((await request.post('/api/v1/service/meetings', { data: meeting })).status()).toBe(401)
  expect((await request.post('/api/v1/service/meetings', { headers, data: { ...meeting, inviteeIds: [] } })).status()).toBe(400)
  await section.getByRole('button', { name: 'Revoke access' }).click()
  await expect(section.getByText('No active API keys.')).toBeVisible()
  expect((await request.post('/api/v1/service/meetings', { headers, data: meeting })).status()).toBe(401)

  expect((await request.post('/api/v1/auth/login', { headers: csrf, data: { username, password } })).ok()).toBe(true)
  const member = 'api-member-' + randomBytes(4).toString('hex')
  const account = await request.post('/api/v1/admin/users', { headers: csrf, data: {
    username: member, email: member + '@example.org', displayName: member, password, role: 'member',
  } })
  expect(account.ok()).toBe(true)
  const { id } = await account.json()
  await request.post('/api/v1/auth/logout', { headers: csrf })
  expect((await request.post('/api/v1/auth/login', { headers: csrf, data: { username: member, password } })).ok()).toBe(true)
  expect((await request.post('/api/v1/auth/password/change', { headers: csrf, data: { current: password, password: password + 'new' } })).ok()).toBe(true)
  const issued = await request.post('/api/v1/auth/api-keys', { headers: csrf, data: { name: 'Member key' } })
  expect(issued.ok()).toBe(true)
  const memberToken = (await issued.json()).token
  expect((await request.post('/api/v1/service/meetings', { headers: { Authorization: 'Bearer ' + memberToken }, data: meeting })).ok()).toBe(true)
  await request.post('/api/v1/auth/logout', { headers: csrf })
  expect((await request.post('/api/v1/auth/login', { headers: csrf, data: { username, password } })).ok()).toBe(true)
  expect((await request.post('/api/v1/admin/users/' + id + '/meeting-creation', { headers: csrf, data: { enabled: false } })).ok()).toBe(true)
  expect((await request.post('/api/v1/service/meetings', { headers: { Authorization: 'Bearer ' + memberToken }, data: meeting })).status()).toBe(401)
})
