import { useId, useState, type FormEvent } from 'react'
import { Icon } from './icons'
import type { Account, ManagedAccount } from '../../../packages/contracts/meetings'
import { api, useLoad } from './client'
import { BrandCard, Loading, Notice, PublicHeader, fields, useAction, usePreferences } from './ui'
import { McpConnections } from './mcp'
import { ApiKeys } from './api-keys'
import type { Language, Theme } from './i18n'

type ChangeAccount = (account: Account) => void

function returnFromLogin() {
  if (location.pathname === '/connect/mcp' && location.search) {
    location.replace(location.pathname + location.search)
    return
  }
  const next = new URLSearchParams(location.search).get('next')
  location.replace(next && /^\/m\/[A-Za-z0-9_-]{22}(?:\/(?:wait|live))?$/.test(next) ? next : '/home')
}

export function Login({ account, onAccount, mcp }: { account: Account | null; onAccount: ChangeAccount; mcp: boolean }) {
  const { t } = usePreferences()
  const [mfa, setMfa] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const action = useAction()
  function submit(event: FormEvent<HTMLFormElement>) {
    const form = fields(event)
    void action.run(async () => {
      const result = mfa
        ? await api<{ account: Account }>('/auth/mfa/verify', 'POST', { code: form.get('code') })
        : await api<{ account?: Account; mfaRequired?: boolean }>('/auth/login', 'POST', { username: form.get('username'), password: form.get('password') })
      if ('mfaRequired' in result && result.mfaRequired) setMfa(true)
      if (result.account?.nextStep) onAccount(result.account)
      else if (result.account) returnFromLogin()
    })
  }
  return <div className="public-layout sign-in-layout">
    <PublicHeader className="sign-in-header"/>
    <main id="main" className="entry">
      <section className="entry-form">
        {account?.nextStep === 'change-password' ? <div className="stack">
          <h1>{t('Change password')}</h1>
          <PasswordForm onAccount={returnFromLogin}/>
        </div> :
          <form key={String(mfa)} className="stack" onSubmit={submit}>
            <div><h1>{t(mfa ? 'Verification code' : 'Sign in')}</h1>
              <p className="muted">{t(mfa ? 'Enter a code from your authenticator or use a recovery code.' : mcp ? 'Sign in to CharMeet to review this MCP connection request.' : 'Enter your account details.')}</p>
            </div>
            {mfa ? <label>{t('Verification code')}<input name="code" autoComplete="one-time-code" dir="ltr" required minLength={6} maxLength={16}/></label> :
              <>
                <label>{t('Username')}<input name="username" autoComplete="username" dir="ltr" required maxLength={40}/></label>
                <div className="password-field">
                  <label>{t('Password')}<input name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required maxLength={128}/></label>
                  <button type="button" className="icon-button" aria-label={t('Show password')} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>
                    <Icon name={showPassword ? 'eye-off' : 'eye'}/>
                  </button>
                </div>
              </>}
            {action.error && <Notice error>{action.error}</Notice>}
            <button className="button primary" disabled={action.busy}>{t(mfa ? 'Verify and sign in' : 'Sign in')}<Icon name="arrow-right" size={18} className="directional"/></button>
            {mfa ? <button className="button quiet" type="button" onClick={() => { action.clearError(); setMfa(false) }}>{t('Back to sign in')}</button> :
              <p className="fine muted">{t('Contact your workspace administrator if you need an account or password reset.')}</p>}
          </form>}
      </section>
      <BrandCard/>
    </main>
  </div>
}

function NewPasswordFields({ temporary = false }: { temporary?: boolean }) {
  const { t } = usePreferences()
  const hint = useId()
  return <>
    <label>{t(temporary ? 'Temporary password' : 'New password')}
      <input name="password" type="password" autoComplete="new-password" required minLength={14} maxLength={128} aria-describedby={hint}/>
    </label>
    <label>{t(temporary ? 'Confirm temporary password' : 'Confirm new password')}
      <input name="confirmation" type="password" autoComplete="new-password" required minLength={14} maxLength={128}/>
    </label>
    <p id={hint} className="fine muted">{t('Use at least 14 characters.')}</p>
  </>
}

function confirmedPassword(form: FormData) {
  const value = form.get('password')
  if (typeof value !== 'string' || value !== form.get('confirmation')) throw new Error('Passwords do not match.')
  return value
}

function PasswordForm({ onAccount }: { onAccount: ChangeAccount }) {
  const { t } = usePreferences()
  const action = useAction()
  const [saved, setSaved] = useState(false)
  function submit(event: FormEvent<HTMLFormElement>) {
    const form = fields(event)
    const element = event.currentTarget
    setSaved(false)
    void action.run(async () => {
      const password = confirmedPassword(form)
      const result = await api<{ account: Account }>('/auth/password/change', 'POST', { current: form.get('current'), password })
      element.reset()
      setSaved(true)
      onAccount(result.account)
    })
  }
  return <form className="stack" onSubmit={submit}>
    <label>{t('Current password')}<input name="current" type="password" autoComplete="current-password" required maxLength={128}/></label>
    <NewPasswordFields/>
    {action.error && <Notice error>{action.error}</Notice>}
    {saved && <Notice>Password updated.</Notice>}
    <button className="button primary" disabled={action.busy}>{t('Save password')}</button>
  </form>
}

function MfaForm({ complete }: { complete: ChangeAccount }) {
  const { t } = usePreferences()
  const action = useAction()
  const [setupKey, setSetupKey] = useState('')
  const [confirmed, setConfirmed] = useState<{ account: Account; recoveryCodes: string[] }>()
  function submit(event: FormEvent<HTMLFormElement>) {
    const form = fields(event)
    void action.run(async () => setConfirmed(await api('/auth/mfa/confirm', 'POST', { code: form.get('code') })))
  }
  if (confirmed) return <div className="stack">
    <h2>{t('Recovery codes')}</h2>
    <p>{t('Store these codes offline. Each code works once.')}</p>
    <ul className="recovery" dir="ltr">{confirmed.recoveryCodes.map(code => <li key={code}><code>{code}</code></li>)}</ul>
    <button className="button primary" onClick={() => complete(confirmed.account)}>{t('Continue to workspace')}</button>
  </div>
  function startSetup() {
    void action.run(async () => {
      const result = await api<{ secret: string }>('/auth/mfa/setup', 'POST')
      setSetupKey(result.secret)
    })
  }
  return <div className="stack">
    {setupKey ? <form className="stack" onSubmit={submit}>
      <p>{t('Enter this key manually in your authenticator.')}</p>
      <input value={setupKey} readOnly dir="ltr" aria-label={t('Authenticator setup key')} autoComplete="off"/>
      <label>{t('Verification code')}<input key={setupKey} name="code" autoComplete="one-time-code" inputMode="numeric" required minLength={6} maxLength={6}/></label>
      <div className="actions">
        <button className="button primary" disabled={action.busy}>{t('Confirm setup')}</button>
        <button type="button" className="button quiet" disabled={action.busy} onClick={startSetup}>{t('Start setup again')}</button>
      </div>
    </form> : <button className="button primary" disabled={action.busy} onClick={startSetup}><Icon name="authenticator" size={19}/>{t('Generate setup key')}</button>}
    {action.error && <Notice error>{action.error}</Notice>}
  </div>
}

function DisableMfaForm({ complete, cancel }: { complete: ChangeAccount; cancel: () => void }) {
  const { t } = usePreferences()
  const action = useAction()
  return <form className="stack" onSubmit={event => {
    const form = fields(event)
    void action.run(async () => {
      const { account } = await api<{ account: Account }>('/auth/mfa/disable', 'POST', { current: form.get('current'), code: form.get('code') })
      complete(account)
    })
  }}>
    <p>{t('Enter your password and a fresh authenticator code or recovery code.')}</p>
    <label>{t('Current password')}<input name="current" type="password" autoComplete="current-password" required maxLength={128}/></label>
    <label>{t('Verification code')}<input name="code" autoComplete="one-time-code" dir="ltr" required minLength={6} maxLength={16}/></label>
    {action.error && <Notice error>{action.error}</Notice>}
    <div className="actions">
      <button className="button danger" disabled={action.busy}>{t('Turn off two-factor authentication')}</button>
      <button className="button quiet" type="button" disabled={action.busy} onClick={cancel}>{t('Cancel')}</button>
    </div>
  </form>
}

type Session = { id: string; createdAt: string; expiresAt: string; current: boolean }

export function Settings({ account, onAccount }: { account: Account; onAccount: ChangeAccount }) {
  const { language, setLanguage, theme, setTheme, t } = usePreferences()
  const sessions = useLoad<{ sessions: Session[] }>('/auth/sessions')
  const action = useAction()
  const profile = useAction()
  const [enrollingMfa, setEnrollingMfa] = useState(false)
  const [disablingMfa, setDisablingMfa] = useState(false)
  const [mfaDisabled, setMfaDisabled] = useState(false)
  const [profileSaved, setProfileSaved] = useState(false)
  return <div className="stack wide-gap">
    <h1>{t('Settings')}</h1>
    <div className="two-column">
      <section className="panel stack">
        <h2>{t('Appearance')}</h2>
        <label>{t('Theme')}<select value={theme} onChange={event => setTheme(event.target.value as Theme)}>
          {(['system', 'light', 'dark'] as const).map(value => <option key={value} value={value}>{t(value[0]!.toUpperCase() + value.slice(1))}</option>)}
        </select></label>
        <label>{t('Language')}<select value={language} onChange={event => setLanguage(event.target.value as Language)}>
          <option value="en">English</option><option value="fa">فارسی</option>
        </select></label>
      </section>
      <section className="panel stack">
        <h2>{t('Account')}</h2>
        <p className="muted"><bdi>{account.username}</bdi></p>
        <form className="stack" onSubmit={event => {
          const form = fields(event)
          setProfileSaved(false)
          void profile.run(async () => {
            const result = await api<{ account: Account }>('/auth/profile', 'PATCH', { displayName: form.get('displayName') })
            onAccount(result.account)
            setProfileSaved(true)
          })
        }}>
          <label>{t('Display name')}<input name="displayName" defaultValue={account.displayName} required maxLength={80}/></label>
          {profile.error && <Notice error>{profile.error}</Notice>}
          {profileSaved && <Notice>Profile updated.</Notice>}
          <button className="button secondary" disabled={profile.busy}>{t('Save profile')}</button>
        </form>
      </section>
    </div>
    <section className="panel stack narrow">
      <h2>{t('Change password')}</h2>
      <PasswordForm onAccount={next => { onAccount(next); sessions.reload() }}/>
    </section>
    <section className="panel stack">
      <h2>{t('Two-factor authentication')}</h2>
      {account.mfaEnabled ? <>
        <span className="status positive">{t('Two-factor authentication is enabled')}</span>
        {disablingMfa ? <DisableMfaForm cancel={() => setDisablingMfa(false)} complete={next => {
          onAccount(next)
          setDisablingMfa(false)
          setMfaDisabled(true)
          sessions.reload()
        }}/> : <button className="button secondary" onClick={() => setDisablingMfa(true)}>{t('Turn off two-factor authentication')}</button>}
      </> : enrollingMfa ? <MfaForm complete={next => { onAccount(next); setEnrollingMfa(false); sessions.reload() }}/> :
        <button className="button secondary" onClick={() => { setMfaDisabled(false); setEnrollingMfa(true) }}>{t('Set up two-factor authentication')}</button>}
      {mfaDisabled && <Notice>Two-factor authentication was turned off. Other sessions were signed out.</Notice>}
    </section>
    <ApiKeys canCreate={account.canCreateMeetings}/>
    <McpConnections/>
    <section className="panel stack">
      <h2>{t('Sessions')}</h2>
      {sessions.error && <Notice error>{sessions.error}</Notice>}
      {action.error && <Notice error>{action.error}</Notice>}
      {!sessions.data && !sessions.error && <Loading/>}
      {sessions.data?.sessions.map(session => <div className="account-row" key={session.id}>
        <span>{t(session.current ? 'Current session' : 'Session')}</span>
        <time className="muted" dateTime={session.createdAt}>{new Date(session.createdAt).toLocaleString(language, { calendar: 'gregory' })}</time>
        <button className="button secondary" disabled={action.busy} onClick={() => void action.run(async () => {
          await api(`/auth/sessions/${session.id}`, 'DELETE')
          if (session.current) location.replace('/login')
          else sessions.reload()
        })}>{t('Revoke')}</button>
      </div>)}
    </section>
  </div>
}

type AuditEvent = { id: string; action: string; createdAt: string }
const auditLabel: Record<string, string> = {
  'operator.account-create': 'Administrator created',
  'admin.account-create': 'Account created',
  'admin.account-active': 'Account enabled',
  'admin.account-disabled': 'Account disabled',
  'account.password-reset': 'Password reset',
  'api-key.create': 'API key created',
  'api-key.revoke': 'API key revoked',
  'account.password-change': 'Password updated',
  'account.profile-update': 'Profile updated.',
  'admin.workspace-policy': 'Workspace policy updated',
  'admin.meeting-create-grant': 'Meeting creation enabled',
  'admin.meeting-create-revoke': 'Meeting creation disabled',
  'account.mfa-enable': 'Two-factor authentication enabled',
  'account.mfa-disable': 'Two-factor authentication turned off',
  'mcp.connection-approved': 'MCP connection approved',
  'mcp.connection-revoked': 'MCP connection revoked',
  'mcp.refresh-reuse': 'MCP connection revoked after token reuse',
  'account.recovery-code': 'Recovery code used',
  'operator.sessions-revoke': 'Administrator sessions revoked',
  'operator.mfa-recovery': 'Administrator MFA reset',
  'meeting.create': 'Meeting created',
  'meeting.update': 'Meeting updated',
  'meeting.cancel': 'Meeting canceled',
  'meeting.rotate-link': 'Meeting link rotated',
  'meeting.invitee-set': 'Meeting invitation added',
  'meeting.invitee-remove': 'Meeting invitation removed',
  'meeting.cohost-set': 'Meeting co-host assigned',
  'meeting.cohost-remove': 'Meeting co-host removed',
}

export function Admin({ account }: { account: Account }) {
  const { t, language } = usePreferences()
  const [search, setSearch] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [cursors, setCursors] = useState<string[]>([])
  const cursor = cursors.at(-1)
  const query = new URLSearchParams({ q: search, ...(cursor ? { after: cursor } : {}) })
  const accounts = useLoad<{ accounts: ManagedAccount[]; next: string | null }>(`/admin/users?${query}`)
  const service = useLoad<{ database: string }>('/admin/health')
  const policy = useLoad<{ version: number; allowGuests: boolean }>('/admin/settings')
  const savePolicy = useAction()
  const audit = useLoad<{ events: AuditEvent[] }>('/admin/audit')
  const create = useAction()
  const manage = useAction()
  const [resetId, setResetId] = useState<string | null>(null)
  const reset = useAction()
  const [resetDone, setResetDone] = useState(false)

  function resetPassword(event: FormEvent<HTMLFormElement>, target: ManagedAccount) {
    const form = fields(event)
    setResetDone(false)
    void reset.run(async () => {
      await api(`/admin/users/${target.id}/reset-password`, 'POST', { password: confirmedPassword(form) })
      if (target.id === account.id) {
        location.replace('/login')
        return
      }
      setResetId(null)
      setResetDone(true)
      audit.reload()
    })
  }
  function provision(event: FormEvent<HTMLFormElement>) {
    const values = fields(event)
    const form = event.currentTarget
    void create.run(async () => {
      await api('/admin/users', 'POST', Object.fromEntries(values))
      form.reset()
      setSearch('')
      setCursors([])
      setSearchInput('')
      accounts.reload()
      audit.reload()
    })
  }
  function changeAccount(user: ManagedAccount, change: string, data?: unknown) {
    void manage.run(async () => {
      await api(`/admin/users/${user.id}/${change}`, 'POST', data)
      setResetId(null)
      accounts.reload()
      audit.reload()
    })
  }
  return <div className="stack wide-gap">
    <h1>{t('Administration')}</h1>
    <div className="two-column">
      <section className="panel stack"><h2>{t('Create account')}</h2>
        <form className="stack" onSubmit={provision}>
          <label>{t('Display name')}<input name="displayName" required maxLength={80}/></label>
          <label>{t('Username')}<input name="username" dir="ltr" required minLength={3} maxLength={40}/></label>
          <label>{t('Email')}<input name="email" type="email" dir="ltr" required maxLength={254}/></label>
          <label>{t('Temporary password')}<input name="password" type="password" autoComplete="new-password" required minLength={14} maxLength={128}/></label>
          <label>{t('Role')}<select name="role"><option value="member">{t('Member')}</option><option value="admin">{t('Administrator')}</option></select></label>
          {create.error && <Notice error>{create.error}</Notice>}
          <button className="button primary" disabled={create.busy}><Icon name="person-add" size={19}/>{t('Create account')}</button>
        </form>
      </section>
      <section className="panel stack">
        <h2>{t('Service status')}</h2>
        {service.error && <Notice error>{service.error}</Notice>}
        {service.data && <span className="status positive">{t('Database ready')}</span>}
        <Notice>Live conferencing is unavailable in this build.</Notice>
        <h2>{t('Workspace policy')}</h2>
        {policy.error && <Notice error>{policy.error}</Notice>}
        {savePolicy.error && <Notice error>{savePolicy.error}</Notice>}
        {policy.data && <form className="stack" key={policy.data.version} onSubmit={event => {
          const values = fields(event)
          void savePolicy.run(async () => {
            const changed = await api<{ version: number; allowGuests: boolean }>('/admin/settings', 'PATCH', {
              allowGuests: values.get('guests') === 'on', version: policy.data!.version,
            })
            policy.replace(changed)
            audit.reload()
          })
        }}>
          <label className="checkbox"><input name="guests" type="checkbox" defaultChecked={policy.data.allowGuests}/>{t('Allow guest access across the workspace')}</label>
          <button className="button secondary" disabled={savePolicy.busy}>{t('Save policy')}</button>
        </form>}
        <h2>{t('Audit activity')}</h2>
        {audit.error && <Notice error>{audit.error}</Notice>}
        {audit.data?.events.slice(0, 10).map(event => <div className="account-row" key={event.id}>
          <span>{t(auditLabel[event.action] ?? 'Workspace activity')}</span>
          <time className="muted" dateTime={event.createdAt}>{new Date(event.createdAt).toLocaleString(language, { calendar: 'gregory' })}</time>
        </div>)}
      </section>
    </div>
    <section className="panel stack"><h2>{t('Accounts')}</h2>
      <form className="actions account-search" onSubmit={event => {
        event.preventDefault()
        setResetId(null)
        setResetDone(false)
        setCursors([])
        setSearch(searchInput.trim())
      }}>
        <label>{t('Search accounts')}<input name="search" type="search" maxLength={254} value={searchInput} onChange={event => setSearchInput(event.target.value)}/></label>
        <button className="button secondary" disabled={reset.busy}>{t('Search')}</button>
      </form>
      {resetDone && <Notice>Temporary password saved. Existing sessions were revoked.</Notice>}
      {accounts.data?.accounts.length === 0 && <p className="muted">{t('No matching accounts.')}</p>}
      {(accounts.error || manage.error) && <Notice error>{accounts.error || manage.error}</Notice>}
      {!accounts.data && !accounts.error && <Loading/>}
      {accounts.data?.accounts.map(user => <div key={user.id} className="account-row">
        <span><b><bdi>{user.displayName}</bdi></b><small className="muted"><bdi>{user.username}</bdi> · {t(user.role === 'admin' ? 'Administrator' : 'Member')} · {t(user.status === 'active' ? 'Active' : 'Disabled')}</small></span>
        <div className="actions">
          {user.role === 'member' && <button className="button secondary" disabled={manage.busy || reset.busy} onClick={() => changeAccount(user, 'meeting-creation', { enabled: !user.canCreateMeetings })}>{t(user.canCreateMeetings ? 'Disable meeting creation' : 'Enable meeting creation')}</button>}
          <button className="button secondary" disabled={manage.busy || reset.busy} onClick={() => changeAccount(user, user.status === 'active' ? 'disable' : 'enable')}>{t(user.status === 'active' ? 'Disable' : 'Enable')}</button>
          <button className="button secondary" disabled={manage.busy || reset.busy} aria-expanded={resetId === user.id} onClick={() => {
            reset.clearError()
            setResetDone(false)
            setResetId(resetId === user.id ? null : user.id)
          }}><Icon name="key" size={16}/>{t('Reset password')}</button>
        </div>
        {resetId === user.id && <form className="reset-form stack" onSubmit={event => resetPassword(event, user)}>
          <h3>{t('Set a temporary password')} <bdi>{user.username}</bdi></h3>
          <p className="muted">{t('The temporary password expires after 72 hours. The account must choose a new password at its next sign-in.')}</p>
          {user.id === account.id && <Notice>This reset signs you out of your administrator account.</Notice>}
          <NewPasswordFields temporary/>
          {reset.error && <Notice error>{reset.error}</Notice>}
          <div className="actions">
            <button className="button primary" disabled={reset.busy}>{t('Save temporary password')}</button>
            <button className="button quiet" type="button" disabled={reset.busy} onClick={() => setResetId(null)}>{t('Cancel')}</button>
          </div>
        </form>}
      </div>)}
      <div className="actions">
        {cursors.length > 0 && <button className="button secondary" disabled={reset.busy} onClick={() => { setResetId(null); setResetDone(false); setCursors(cursors.slice(0, -1)) }}>{t('Previous')}</button>}
        {accounts.data?.next && <button className="button secondary" disabled={reset.busy} onClick={() => { setResetId(null); setResetDone(false); setCursors([...cursors, accounts.data!.next!]) }}>{t('Next')}</button>}
      </div>
    </section>
  </div>
}
