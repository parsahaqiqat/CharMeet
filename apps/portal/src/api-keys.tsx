import { useState, type FormEvent } from 'react'
import { api, useLoad } from './client'
import { fields, Loading, Notice, useAction, usePreferences } from './ui'

type Key = { id: string; name: string; createdAt: string }

export function ApiKeys({ canCreate }: { canCreate: boolean }) {
  const { t, language } = usePreferences()
  const list = useLoad<{ keys: Key[] }>('/auth/api-keys')
  const action = useAction()
  const [token, setToken] = useState('')
  function create(event: FormEvent<HTMLFormElement>) {
    const form = fields(event)
    setToken('')
    void action.run(async () => {
      const result = await api<{ token: string }>('/auth/api-keys', 'POST', { name: form.get('name') })
      setToken(result.token)
      list.reload()
    })
  }
  return <section className="panel stack">
    <h2>{t('API keys')}</h2>
    <p className="muted">{t('API keys can create meetings for your account. Copy the key now; it will be shown only once.')}</p>
    {canCreate && <form className="actions" onSubmit={create}>
      <label>{t('Key name')}<input name="name" required maxLength={80}/></label>
      <button className="button secondary" disabled={action.busy}>{t('Create API key')}</button>
    </form>}
    {token && <label>{t('Your new API key')}<input value={token} readOnly dir="ltr" onFocus={event => event.currentTarget.select()}/></label>}
    {(action.error || list.error) && <Notice error>{action.error || list.error}</Notice>}
    {!list.data && !list.error && <Loading/>}
    {list.data?.keys.length === 0 && <p className="muted">{t('No active API keys.')}</p>}
    {list.data?.keys.map(key => <div className="account-row" key={key.id}>
      <span><bdi>{key.name}</bdi> · <time dateTime={key.createdAt}>{new Date(key.createdAt).toLocaleDateString(language)}</time></span>
      <button className="button danger" disabled={action.busy} onClick={() => void action.run(async () => {
        await api('/auth/api-keys/' + key.id, 'DELETE')
        setToken('')
        list.reload()
      })}>{t('Revoke access')}</button>
    </div>)}
  </section>
}
