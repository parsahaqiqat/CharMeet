import { useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { CalendarDays, LayoutGrid, LogOut, Settings2, ShieldCheck } from 'lucide-react'
import type { Account } from '../../../packages/contracts/meetings'
import { Admin, Login, Settings } from './account'
import { api, useLoad } from './client'
import { McpConsent } from './mcp'
import { Calendar, Home, Join, MeetingDetail, MeetingForm } from './meetings'
import { Brand, Loading, MobileNavigation, Notice, PreferencesProvider, PublicHeader, useAction, usePreferences } from './ui'
import '../../../packages/specimen/snapshot/tokens.css'
import './styles.css'

function Shell({ account, path, children }: { account: Account; path: string; children: ReactNode }) {
  const { t } = usePreferences()
  const [open, setOpen] = useState(false)
  const action = useAction()
  const entries = [
    { path: '/home', label: 'Overview', Icon: LayoutGrid, active: path === '/home' || path.startsWith('/meetings/') },
    { path: '/calendar', label: 'Calendar', Icon: CalendarDays, active: path === '/calendar' },
    { path: '/settings', label: 'Settings', Icon: Settings2, active: path === '/settings' },
    ...(account.role === 'admin' ? [{ path: '/admin', label: 'Administration', Icon: ShieldCheck, active: path === '/admin' }] : []),
  ]
  return <div className="workspace">
    <a className="skip-link" href="#main">{t('Skip to content')}</a>
    <header className="workspace-header">
      <Brand/>
      <MobileNavigation open={open} change={() => setOpen(value => !value)}/>
    </header>
    <aside className={`sidebar ${open ? 'expanded' : ''}`}>
      <nav id="workspace-nav" className="navigation" aria-label={t('Workspace')}>
        {entries.map(({ path: href, label, Icon, active }) => <a href={href} key={href} aria-current={active ? 'page' : undefined}><Icon size={21} strokeWidth={1.75}/>{t(label)}</a>)}
      </nav>
      <div className="sidebar-footer">
        <div className="profile">
          <span className="avatar" aria-hidden="true">{Array.from(account.displayName).slice(0, 1).join('').toLocaleUpperCase()}</span>
          <span><strong><bdi>{account.displayName}</bdi></strong><small className="muted">{t(account.role === 'admin' ? 'Administrator' : 'Member')}</small></span>
        </div>
        <button className="button quiet" disabled={action.busy} onClick={() => void action.run(async () => { await api('/auth/logout', 'POST'); location.replace('/login') })}><LogOut size={18}/>{t('Sign out')}</button>
        {action.error && <Notice error>{action.error}</Notice>}
      </div>
    </aside>
    <main id="main" className="workspace-main" tabIndex={-1}>{children}</main>
  </div>
}

function App() {
  const { t } = usePreferences()
  const auth = useLoad<{ account: Account | null }>('/auth/me')
  const [override, setAccount] = useState<Account>()
  const account = override ?? auth.data?.account ?? null
  const path = location.pathname.replace(/\/$/, '') || '/home'
  const join = /^\/m\/([A-Za-z0-9_-]{22})(?:\/(?:wait|live))?$/.exec(path)
  const detail = /^\/meetings\/([a-f0-9-]{36})(\/edit)?$/i.exec(path)
  if (join?.[1]) return <Join slugValue={join[1]} signedIn={Boolean(account && !account.nextStep)}/>
  if (auth.error) return <div className="public-layout"><PublicHeader/><main id="main" className="join-layout stack"><Notice error>{auth.error}</Notice><button className="button secondary" onClick={() => location.reload()}>{t('Try again')}</button></main></div>
  if (!auth.data) return <div className="public-layout"><PublicHeader/><main id="main" className="join-layout"><Loading/></main></div>
  if (account?.nextStep || !account) return <Login account={account} onAccount={setAccount} mcp={path === '/connect/mcp'}/>
  let content: ReactNode
  if (path === '/home' || path === '/login') content = <Home canCreate={account.canCreateMeetings}/>
  else if (path === '/calendar') content = <Calendar canCreate={account.canCreateMeetings}/>
  else if (path === '/meetings/new') content = account.canCreateMeetings ? <MeetingForm/> : <Notice error>Meeting creation is disabled for your account.</Notice>
  else if (detail?.[1]) content = <MeetingDetail id={detail[1]} edit={Boolean(detail[2])}/>
  else if (path === '/connect/mcp') content = <McpConsent username={account.username}/>
  else if (path === '/settings') content = <Settings account={account} onAccount={setAccount}/>
  else if (path === '/admin' && account.role === 'admin') content = <Admin account={account}/>
  else content = <div className="stack"><h1>{t('Page not found')}</h1><a className="button secondary" href="/home">{t('Return home')}</a></div>
  return <Shell account={account} path={path}>{content}</Shell>
}

const element = document.getElementById('root')
if (!element) throw new Error('Missing portal root')
createRoot(element).render(<PreferencesProvider><App/></PreferencesProvider>)
