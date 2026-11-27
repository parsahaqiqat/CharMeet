import { randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { expect, test, type Page } from '@playwright/test'
import { Secret, TOTP } from 'otpauth'

const origin = process.env.CHARMEET_TEST_ORIGIN ?? 'http://localhost:8787'
const csrf = { Origin: origin, 'X-CharMeet-CSRF': '1' }
const project = process.env.CHARMEET_TEST_PROJECT ?? 'charmeet-verification'
const tag = randomBytes(4).toString('hex')
const admin = `testadmin-${tag}`
const adminPassword = randomBytes(24).toString('base64url')
const user = `member-${tag}`
const temporaryPassword = randomBytes(24).toString('base64url')
const memberPassword = randomBytes(24).toString('base64url')
const nextMemberPassword = randomBytes(24).toString('base64url')
const memberReset = randomBytes(24).toString('base64url')
const adminReset = randomBytes(24).toString('base64url')
const peerAdmin = `peeradmin-${tag}`
const peerTemporary = randomBytes(24).toString('base64url')
const peerReset = randomBytes(24).toString('base64url')
const nextAdminPassword = randomBytes(24).toString('base64url')

function assertTestTarget() {
  const target = new URL(origin)
  if (project !== 'charmeet-verification' || !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)) {
    throw new Error('Run against the local charmeet-verification Compose project.')
  }
}

async function signIn(page: Page, name: string, password: string) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(name)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}

async function assertTheme(page: Page, dark = false) {
  await expect(page.locator('body')).toHaveCSS('background-color', dark ? 'rgb(18, 19, 22)' : 'rgb(255, 255, 255)')
  await expect(page.getByRole('main')).not.toContainText(/jitsi/i)
  await expect(page).toHaveTitle('CharMeet')
  expect(await page.locator('body').evaluate(node => getComputedStyle(node).getPropertyValue('--cm-primary').trim())).toBe('#ff5b23')
}

async function fillPasswordChange(page: Page, current: string, next: string) {
  await page.getByLabel('Current password', { exact: true }).fill(current)
  await page.getByLabel('New password', { exact: true }).fill(next)
  await page.getByLabel('Confirm new password', { exact: true }).fill(next)
  await page.getByRole('button', { name: 'Save password' }).click()
}

async function resetFromAdmin(page: Page, username: string, password: string) {
  await page.getByRole('searchbox', { name: 'Search accounts' }).fill(username)
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  const target = page.locator('.account-row').filter({ has: page.getByText(username, { exact: true }) })
  await target.getByRole('button', { name: 'Reset password' }).click()
  const resetForm = target.locator('form')
  await resetForm.getByLabel('Temporary password', { exact: true }).fill(password)
  await resetForm.getByLabel('Confirm temporary password', { exact: true }).fill(password)
  await resetForm.getByRole('button', { name: 'Save temporary password' }).click()
}

test.beforeAll(() => {
  assertTestTarget()
  const remote = 'umask 077; f=$(mktemp); trap \'rm -f "$f"\' EXIT; cat > "$f"; charmeet admin create --username "$1" --email "$2" --password-file "$f"'
  execFileSync('docker', ['compose', '-p', project, 'exec', '-T', 'api', 'sh', '-c', remote, 'sh', admin, `${admin}@example.org`], { input: adminPassword })
})

test('portal, authorization, account lifecycle and upstream-disabled media', async ({ page, browser, request }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => {
        const canvas = document.createElement('canvas')
        canvas.width = 320
        canvas.height = 180
        canvas.getContext('2d')?.fillRect(0, 0, 320, 180)
        return canvas.captureStream(15)
      },
    })
  })
  await signIn(page, admin, adminPassword)
  await expect(page.getByRole('heading', { name: 'Set up two-factor authentication' })).toBeVisible()
  await assertTheme(page)
  expect((await page.request.get('/api/v1/admin/users')).status()).toBe(403)
  await page.getByRole('button', { name: 'Generate setup key' }).click()
  const key = page.getByRole('textbox', { name: 'Authenticator setup key' })
  await expect(key).not.toBeEmpty()
  const secret = Secret.fromBase32(await key.inputValue())
  await page.getByLabel('Verification code').fill(new TOTP({ secret }).generate())
  await page.getByRole('button', { name: 'Confirm setup' }).click()
  await expect(page.getByRole('heading', { name: 'Recovery codes' })).toBeVisible()
  const [recovery, secondRecovery] = await page.locator('.recovery code').allTextContents()
  await page.getByRole('button', { name: 'Continue to workspace' }).click()
  await expect(page.getByRole('heading', { name: 'Meeting overview' })).toBeVisible()
  expect((await request.post('/api/v1/meetings', { headers: csrf, data: {} })).status()).toBe(401)
  expect((await page.request.post('/api/v1/meetings', { headers: { Origin: 'https://example.org' }, data: {} })).status()).toBe(403)

  await page.getByRole('link', { name: 'Administration' }).click()
  await assertTheme(page)
  await page.getByLabel('Display name').fill('Meeting colleague')
  await page.getByLabel('Username').fill(user)
  await page.getByLabel('Email').fill(`${user}@example.org`)
  await page.getByLabel('Temporary password').fill(temporaryPassword)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText(user, { exact: true })).toBeVisible()

  await page.goto('/meetings/new')
  await assertTheme(page)
  await page.getByLabel('Title').fill('Private planning session')
  await page.getByLabel('Time zone').fill('Asia/Tehran')
  await page.getByLabel('Starts').fill('2099-12-03T10:00')
  await page.getByLabel('Ends').fill('2099-12-03T10:40')
  await page.getByLabel('Search members').fill(user)
  await page.getByRole('button', { name: 'Invite', exact: true }).click()
  await page.getByRole('button', { name: 'Create meeting' }).click()
  await expect(page.getByRole('heading', { name: 'Private planning session' })).toBeVisible()
  await assertTheme(page)
  const detailPage = page.url()
  const meetingId = new URL(detailPage).pathname.split('/').at(-1)!
  const oldLink = await page.getByLabel('Meeting link').inputValue()
  const oldSlug = new URL(oldLink).pathname.split('/').at(-1)!
  const endpoint = `/api/v1/meetings/${meetingId}`
  const meeting = await (await page.request.get(endpoint)).json()
  expect(meeting.startAt).toBe('2099-12-03T06:30:00.000Z')
  const file = await page.request.get(endpoint + '/calendar.ics')
  expect(file.headers()['content-type']).toContain('text/calendar')
  expect(await file.text()).toContain('DTSTART:20991203T063000Z')
  const noMedia = await page.request.post(endpoint + '/start', { headers: csrf })
  expect(noMedia.status()).toBe(503)
  expect((await noMedia.json()).code).toBe('CONFERENCING_UNAVAILABLE')

  const guest = await request.get(`/api/v1/join/${oldSlug}`)
  expect(await guest.json()).toMatchObject({ title: null, meetingId: null, startAt: null, decision: 'WAIT_FOR_HOST', conferencingAvailable: false })
  expect((await request.get(endpoint)).status()).toBe(401)
  const member = await browser.newPage({ baseURL: origin })
  await signIn(member, user, temporaryPassword)
  await expect(member.getByRole('heading', { name: 'Change password' })).toBeVisible()
  expect((await member.request.get(endpoint)).status()).toBe(403)
  await fillPasswordChange(member, temporaryPassword, memberPassword)
  await expect(member.getByRole('heading', { name: 'Meeting overview' })).toBeVisible()
  await member.getByRole('button', { name: 'Your invitations' }).click()
  await expect(member.getByRole('link', { name: /Private planning session/ })).toBeVisible()
  expect((await member.request.post(endpoint + '/cancel', { headers: csrf })).status()).toBe(403)
  expect((await member.request.get('/api/v1/admin/users')).status()).toBe(403)
  expect(await (await member.request.get(`/api/v1/join/${oldSlug}`)).json()).toMatchObject({ title: 'Private planning session', decision: 'WAIT_FOR_HOST' })

  const memberId = (await (await member.request.get('/api/v1/auth/me')).json()).account.id
  expect((await member.request.post(`/api/v1/admin/users/${memberId}/reset-password`, { headers: csrf, data: { password: memberReset } })).status()).toBe(403)
  const secondSession = await browser.newPage({ baseURL: origin })
  await signIn(secondSession, user, memberPassword)
  await expect(secondSession.getByRole('heading', { name: 'Meeting overview' })).toBeVisible()
  await member.goto('/settings')
  await expect(member.getByRole('heading', { name: 'Change password' })).toBeVisible()
  await member.getByLabel('Current password', { exact: true }).fill(memberPassword)
  await member.getByLabel('New password', { exact: true }).fill(nextMemberPassword)
  await member.getByLabel('Confirm new password', { exact: true }).fill(memberPassword)
  await member.getByRole('button', { name: 'Save password' }).click()
  await expect(member.getByRole('alert')).toContainText('Passwords do not match.')
  await fillPasswordChange(member, memberPassword, nextMemberPassword)
  await expect(member.getByText('Password updated.', { exact: true })).toBeVisible()
  expect((await secondSession.request.get(endpoint)).status()).toBe(401)
  expect((await member.request.get(endpoint)).ok()).toBe(true)
  await secondSession.close()

  const joinPath = new URL(oldLink).pathname
  for (const dark of [false, true]) {
    await page.evaluate(mode => localStorage.setItem('charmeet-theme', mode ? 'dark' : 'light'), dark)
    for (const path of ['/home', '/calendar', '/settings', '/admin', '/meetings/new', detailPage, detailPage + '/edit', joinPath, joinPath + '/wait', joinPath + '/live', '/missing']) {
      await page.goto(path)
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible()
      await assertTheme(page, dark)
    }
  }
  await page.evaluate(() => localStorage.setItem('charmeet-theme', 'light'))
  await page.goto('/calendar')
  await assertTheme(page)
  await page.getByRole('button', { name: 'All', exact: true }).click()
  await expect(page.getByRole('link', { name: /Private planning session/ })).toBeVisible()
  await page.goto('/settings')
  await assertTheme(page)
  await page.getByLabel('Display name').fill('Meeting organizer')
  await page.getByRole('button', { name: 'Save profile' }).click()
  await expect(page.getByText('Profile updated.')).toBeVisible()
  await expect(page.locator('.profile').getByText('Meeting organizer')).toBeVisible()
  await page.getByLabel('Theme').selectOption('dark')
  await page.getByLabel('Language').selectOption('fa')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await assertTheme(page, true)
  await page.goto(new URL(oldLink).pathname)
  await expect(page.getByRole('heading', { name: 'Private planning session' })).toBeVisible()
  await assertTheme(page, true)
  await page.getByRole('button', { name: 'فعال‌سازی پیش‌نمایش' }).click()
  await expect(page.locator('video')).toBeVisible()
  await page.getByRole('button', { name: 'توقف پیش‌نمایش' }).click()
  await expect(page.locator('video')).toHaveCount(0)
  await page.setViewportSize({ width: 360, height: 760 })
  expect(await page.locator('html').evaluate(node => node.scrollWidth)).toBe(360)
  await page.goto('/settings')
  await page.getByLabel('زبان').selectOption('en')
  await page.getByLabel('Theme').selectOption('light')
  await page.goto(detailPage)
  await page.getByRole('link', { name: 'Edit meeting' }).click()
  await page.getByLabel('Title').fill('Updated private planning')
  await page.getByRole('button', { name: 'Save meeting' }).click()
  await expect(page.getByRole('heading', { name: 'Updated private planning' })).toBeVisible()
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Rotate link' }).click()
  await expect.poll(async () => (await request.get(`/api/v1/join/${oldSlug}`)).status()).toBe(404)
  await expect(page.getByLabel('Meeting link')).not.toHaveValue(oldLink)
  const newLink = await page.getByLabel('Meeting link').inputValue()
  await page.goto('/admin')
  const workspaceGuests = page.getByRole('checkbox', { name: 'Allow guest access across the workspace' })
  await workspaceGuests.uncheck()
  await page.getByRole('button', { name: 'Save policy' }).click()
  const joinEndpoint = '/api/v1/join/' + new URL(newLink).pathname.split('/').at(-1)
  await expect.poll(async () => (await (await request.get(joinEndpoint)).json()).decision).toBe('DENIED')
  await expect(page.getByRole('button', { name: 'Save policy' })).toBeEnabled()
  expect((await member.request.patch('/api/v1/admin/settings', { headers: csrf, data: { allowGuests: true, version: 2 } })).status()).toBe(403)
  await workspaceGuests.check()
  await page.getByRole('button', { name: 'Save policy' }).click()
  await expect.poll(async () => (await (await request.get(joinEndpoint)).json()).decision).toBe('WAIT_FOR_HOST')
  const accountRow = page.locator('.account-row').filter({ hasText: user })
  await accountRow.getByRole('button', { name: 'Disable meeting creation' }).click()
  await expect(accountRow.getByRole('button', { name: 'Enable meeting creation' })).toBeVisible()
  expect((await member.request.get(endpoint)).status()).toBe(401)
  await signIn(member, user, nextMemberPassword)
  await expect(member.getByRole('heading', { name: 'Meeting overview' })).toBeVisible()
  await expect(member.getByRole('link', { name: 'New meeting' })).toHaveCount(0)
  expect((await member.request.post('/api/v1/meetings', {
    headers: csrf, data: { kind: 'instant', title: 'Denied', timeZone: 'UTC', startAt: null, endAt: null, allowGuests: true },
  })).status()).toBe(403)
  expect((await member.request.get(endpoint)).ok()).toBe(true)
  await page.goto(detailPage)

  const guestPage = await browser.newPage({ baseURL: origin })
  await guestPage.goto(newLink)
  await expect(guestPage.getByRole('heading', { name: 'Meeting details' })).toBeVisible()
  await guestPage.evaluate(() => localStorage.setItem('charmeet-theme', 'dark'))
  await guestPage.goto('/login')
  await expect(guestPage.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await assertTheme(guestPage, true)
  await guestPage.close()
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Cancel meeting' }).click()
  await expect(page.getByText('Canceled meetings remain visible in your history.')).toBeVisible()
  await page.goto('/admin')
  await resetFromAdmin(page, user, memberReset)
  await expect(page.getByText('Temporary password saved. Existing sessions were revoked.')).toBeVisible()
  expect((await member.request.get(endpoint)).status()).toBe(401)
  await signIn(member, user, nextMemberPassword)
  await expect(member.getByRole('alert')).toContainText('The credentials were not accepted.')
  await signIn(member, user, memberReset)
  await expect(member.getByRole('heading', { name: 'Change password' })).toBeVisible()
  await fillPasswordChange(member, memberReset, memberPassword)
  await expect(member.getByRole('heading', { name: 'Meeting overview' })).toBeVisible()
  await page.locator('.account-row').filter({ hasText: user }).getByRole('button', { name: 'Disable', exact: true }).click()
  await expect(page.locator('.account-row').filter({ hasText: user }).getByRole('button', { name: 'Enable', exact: true })).toBeVisible()
  expect((await member.request.get(endpoint)).status()).toBe(401)
  await member.close()

  expect((await page.request.post('/api/v1/auth/logout', { headers: csrf })).ok()).toBe(true)
  await signIn(page, admin, adminPassword)
  await page.getByLabel('Verification code').fill(recovery!)
  await page.getByRole('button', { name: 'Verify and sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Meeting overview' })).toBeVisible()
  await page.goto('/admin')
  expect((await page.request.post('/api/v1/admin/users', {
    headers: csrf, data: { username: peerAdmin, displayName: 'Peer administrator', email: `${peerAdmin}@example.org`, password: peerTemporary, role: 'admin' },
  })).ok()).toBe(true)
  await resetFromAdmin(page, peerAdmin, peerReset)
  await expect(page.getByText('Temporary password saved. Existing sessions were revoked.')).toBeVisible()
  const peerSession = await browser.newPage({ baseURL: origin })
  await signIn(peerSession, peerAdmin, peerReset)
  await expect(peerSession.getByRole('heading', { name: 'Change password' })).toBeVisible()
  expect((await peerSession.request.get('/api/v1/admin/users')).status()).toBe(403)
  await peerSession.close()
  await resetFromAdmin(page, admin, adminReset)
  await expect(page).toHaveURL(/\/login$/)
  expect((await page.request.get('/api/v1/admin/users')).status()).toBe(401)
  await signIn(page, admin, adminReset)
  await page.getByLabel('Verification code').fill(secondRecovery!)
  await page.getByRole('button', { name: 'Verify and sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Change password' })).toBeVisible()
  await fillPasswordChange(page, adminReset, nextAdminPassword)
  await expect(page.getByRole('heading', { name: 'Meeting overview' })).toBeVisible()
  execFileSync('docker', ['compose', '-p', project, 'exec', '-T', 'api', 'charmeet', 'admin', 'recover-mfa', '--username', admin, '--confirm', admin])
  expect((await page.request.get('/api/v1/admin/users')).status()).toBe(401)
  await signIn(page, admin, nextAdminPassword)
  await expect(page.getByRole('heading', { name: 'Set up two-factor authentication' })).toBeVisible()
})
