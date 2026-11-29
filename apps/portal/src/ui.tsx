import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { AlertCircle, Clapperboard, Globe2, Menu, Monitor, X } from 'lucide-react'
import { translate, type Language, type Theme } from './i18n'
import { Wordmark } from './brand'

const Preferences = createContext({
  language: 'en' as Language, theme: 'system' as Theme,
  setLanguage: (_: Language) => {}, setTheme: (_: Theme) => {},
})

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => localStorage.getItem('charmeet-language') === 'fa' ? 'fa' : 'en')
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('charmeet-theme')
    return saved === 'light' || saved === 'dark' ? saved : 'system'
  })
  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = language === 'fa' ? 'rtl' : 'ltr'
    localStorage.setItem('charmeet-language', language)
  }, [language])
  useEffect(() => {
    if (theme === 'system') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = theme
    localStorage.setItem('charmeet-theme', theme)
  }, [theme])
  return <Preferences.Provider value={{ language, theme, setLanguage, setTheme }}>{children}</Preferences.Provider>
}

export function usePreferences() {
  const preferences = useContext(Preferences)
  return { ...preferences, t: (label: string) => translate(preferences.language, label) }
}

export function Brand() {
  const { language, t } = usePreferences()
  return <a className="brand" href="/home" aria-label={t('CharMeet home')}>
    <img className="brand-symbol" src="/brand/symbol.svg" alt="" width={28} height={28} />
    <Wordmark language={language} />
  </a>
}

export function PublicHeader() {
  const { language, setLanguage, theme, setTheme, t } = usePreferences()
  return <header className="public-header">
    <Brand />
    <div className="actions">
      <button className="icon-button" onClick={() => setLanguage(language === 'fa' ? 'en' : 'fa')} aria-label={t('Language')}><Globe2 size={19}/><span>{language === 'fa' ? 'EN' : 'فا'}</span></button>
      <button className="icon-button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={t('Theme')}><Monitor size={19}/></button>
    </div>
  </header>
}

export function Loading() {
  const { t } = usePreferences()
  return <p className="muted" role="status">{t('Loading…')}</p>
}

export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  const { t } = usePreferences()
  return <div className={error ? 'notice error' : 'notice'} role={error ? 'alert' : 'status'}>
    <AlertCircle size={19} aria-hidden="true"/><span>{typeof children === 'string' ? t(children) : children}</span>
  </div>
}

export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(task: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await task() }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'The request could not be completed.') }
    finally { setBusy(false) }
  }
  return { busy, error, run, clearError: () => setError('') }
}

export function fields(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  return new FormData(event.currentTarget)
}

export function MobileNavigation({ open, change }: { open: boolean; change: () => void }) {
  const { t } = usePreferences()
  return <button className="icon-button mobile-nav" aria-expanded={open} aria-controls="workspace-nav" onClick={change} aria-label={t(open ? 'Close menu' : 'Open menu')}>
    {open ? <X size={22}/> : <Menu size={22}/>}
  </button>
}

export function BrandCard() {
  const { t } = usePreferences()
  return <div className="brand-card">
    <Clapperboard size={30} strokeWidth={1.6} aria-hidden="true"/>
    <div className="brand-card-holes" aria-hidden="true">{Array.from({ length: 12 }, (_, index) => <b key={index}/>)}</div>
    <p>{t('Your meetings. Your infrastructure.')}</p>
  </div>
}
