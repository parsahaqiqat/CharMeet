import { useState } from 'react'
import { usePreferences, Loading, Notice, useAction } from './ui'
import { Icon } from './icons'
import { api, useLoad } from './client'
import { mcpPermissions, type McpConnection, type McpScope } from '../../../packages/contracts/mcp'

type Consent = { name: string; redirectUri: string; scopes: McpScope[] }

export function McpConsent({ username }: { username: string }) {
  const { t } = usePreferences()
  const request = useLoad<Consent>('/mcp/consent' + location.search)
  const [selection, setSelection] = useState<McpScope[]>([])
  const action = useAction()
  function decide(approve: boolean) {
    void action.run(async () => {
      const params = Object.fromEntries(new URLSearchParams(location.search))
      const { redirect } = await api<{ redirect: string }>('/mcp/consent', 'POST', { params, scopes: selection, approve })
      location.replace(redirect)
    })
  }
  const groups = {
    'Read access': request.data?.scopes.filter(scope => !scope.startsWith('admin:') && scope.endsWith(':read')),
    'Change access': request.data?.scopes.filter(scope => !scope.startsWith('admin:') && !scope.endsWith(':read')),
    'Administration access': request.data?.scopes.filter(scope => scope.startsWith('admin:')),
  }
  return <section className="panel stack consent-panel">
    <h1 className="consent-title"><Icon name="lock" size={24}/>{t('Connect an MCP client')}</h1>
    {request.error && <Notice error>{request.error}</Notice>}
    {action.error && <Notice error>{action.error}</Notice>}
    {!request.data && !request.error && <Loading/>}
    {request.data && <>
      <p><strong><bdi>{request.data.name}</bdi></strong></p>
      <p className="muted">{t('Signed in as')} <bdi>{username}</bdi></p>
      <p className="muted">{t('Return address')} <bdi dir="ltr">{request.data.redirectUri}</bdi></p>
      <p>{t('Choose what this client can access. Verify the return address before approving.')}</p>
      <div className="consent-permissions" role="group" aria-label={t('Permissions')}>
        {Object.entries(groups).map(([label, scopes]) => Boolean(scopes?.length) &&
          <fieldset key={label} disabled={action.busy}>
            <legend>{t(label)}</legend>
            {scopes?.map(scope => <label className="checkbox" key={scope}>
              <input type="checkbox" checked={selection.includes(scope)} onChange={event => {
                setSelection(event.target.checked ? [...selection, scope] : selection.filter(item => item !== scope))
              }}/>
              {t(mcpPermissions[scope])}
            </label>)}
          </fieldset>)}
      </div>
      {request.data.scopes.length > 0 && !selection.length && <p className="fine muted">{t('Select a permission to approve this connection.')}</p>}
      {!request.data.scopes.length && <Notice>None of the requested permissions are available to this account.</Notice>}
      <div className="actions">
        <button className="button primary" disabled={action.busy || selection.length === 0} onClick={() => decide(true)}>{t('Approve selected access')}</button>
        <button className="button secondary" disabled={action.busy} onClick={() => decide(false)}>{t('Deny access')}</button>
        <button className="button quiet" disabled={action.busy} onClick={() => void action.run(async () => {
          await api('/auth/logout', 'POST')
          location.reload()
        })}>{t('Switch account')}</button>
      </div>
    </>}
  </section>
}

export function McpConnections() {
  const { t, language } = usePreferences()
  const list = useLoad<{ connections: McpConnection[] }>('/mcp/connections')
  const action = useAction()
  return <section className="panel stack">
    <h2>{t('MCP connections')}</h2>
    <p className="muted">{t('To change permissions, revoke the connection and authorize it again from your client.')}</p>
    {(list.error || action.error) && <Notice error>{list.error || action.error}</Notice>}
    {!list.data && !list.error && <Loading/>}
    {list.data?.connections.length === 0 && <p className="muted">{t('No active MCP connections.')}</p>}
    {list.data?.connections.map(connection => <div className="account-row" key={connection.id}>
      <div className="stack">
        <strong><bdi>{connection.name}</bdi></strong>
        <div><span className="muted">{t('Expires')} </span><time dateTime={connection.expiresAt}>{new Date(connection.expiresAt).toLocaleDateString(language)}</time></div>
        <ul>{connection.scopes.map(scope => <li key={scope}>{t(mcpPermissions[scope])}</li>)}</ul>
      </div>
      <button className="button danger" disabled={action.busy} onClick={() => void action.run(async () => {
        await api(`/mcp/connections/${connection.id}`, 'DELETE')
        list.replace({ connections: list.data!.connections.filter(item => item.id !== connection.id) })
      })}>{t('Revoke access')}</button>
    </div>)}
  </section>
}
