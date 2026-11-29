import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Icon } from './icons'
import type { Meeting, MeetingInput } from '../../../packages/contracts/meetings'
import { meetingSlugPattern } from '../../../packages/contracts/slug'
import { allMeetings, api, useLoad } from './client'
import { Loading, Notice, PublicHeader, fields, useAction, usePreferences } from './ui'

const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone
const moment = (value: string, language: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(language, { calendar: language === 'fa' ? 'persian' : 'gregory', ...options }).format(new Date(value))
const statusLabel = { scheduled: 'Scheduled', starting: 'Starting', active: 'Active', canceled: 'Canceled', ended: 'Ended' }
const isHistory = (meeting: Meeting) => meeting.status === 'canceled' || meeting.status === 'ended' || Boolean(meeting.endAt && Date.parse(meeting.endAt) < Date.now())
type DirectoryMember = { id: string; displayName: string; username: string }
type ChosenMember = Pick<DirectoryMember, 'id' | 'displayName'>

function useMeetings() {
  const [state, setState] = useState<{ meetings?: Meeting[]; error?: string }>({})
  useEffect(() => {
    const abort = new AbortController()
    allMeetings(abort.signal).then(meetings => setState({ meetings }), error => {
      if (!abort.signal.aborted) setState({ error: error.message })
    })
    return () => abort.abort()
  }, [])
  return state
}

function MeetingRows({ meetings, empty = 'No meetings here yet.' }: { meetings: Meeting[]; empty?: string }) {
  const { t, language } = usePreferences()
  if (!meetings.length) return <div className="empty"><Icon name="calendar" size={25}/><p>{t(empty)}</p></div>
  return <ul className="meeting-list">
    {meetings.map(meeting => <li key={meeting.id}><a className="meeting-row" href={`/meetings/${meeting.id}`}>
      <span className="meeting-glyph">{meeting.kind === 'instant' ? <Icon name="instant" size={20}/> : <Icon name="calendar" size={20}/>}</span>
      <span className="meeting-text"><strong><bdi>{meeting.title}</bdi></strong>
        {meeting.startAt ? <time dateTime={meeting.startAt}>{moment(meeting.startAt, language, { dateStyle: 'medium', timeStyle: 'short' })}</time> : <span>{t('Instant')}</span>}
      </span>
      <span className={`status ${meeting.status === 'canceled' ? 'negative' : ''}`}>{t(statusLabel[meeting.status])}</span>
      <Icon name="open" size={18} className="row-arrow directional"/>
    </a></li>)}
  </ul>
}

export function Home({ canCreate }: { canCreate: boolean }) {
  const { t } = usePreferences()
  const { meetings, error } = useMeetings()
  const [tab, setTab] = useState<'upcoming' | 'invitations' | 'history'>('upcoming')
  const [invalid, setInvalid] = useState(false)
  const displayed = meetings?.filter(meeting =>
    tab === 'history' ? isHistory(meeting) : !isHistory(meeting) && (tab !== 'invitations' || meeting.role !== 'owner'))
  displayed?.sort((a, b) => tab === 'history'
    ? (b.startAt ?? '').localeCompare(a.startAt ?? '')
    : (a.startAt ?? '').localeCompare(b.startAt ?? ''))
  function openLink(event: FormEvent<HTMLFormElement>) {
    const value = String(fields(event).get('link') ?? '').trim()
    try {
      const destination = new URL(value, location.origin)
      const [, prefix, rawSlug, extra] = destination.pathname.split('/')
      if (destination.origin !== location.origin || prefix !== 'm' || (!rawSlug || !meetingSlugPattern.test(rawSlug)) || extra !== undefined) throw new Error()
      location.assign(destination.pathname)
    } catch { setInvalid(true) }
  }
  return <div className="stack wide-gap">
    <header className="page-heading"><div><h1>{t('Meeting overview')}</h1></div>
      {canCreate && <div className="actions">
        <a href="/meetings/new?kind=instant" className="button secondary"><Icon name="meeting-new" size={20}/>{t('New meeting')}</a>
        <a href="/meetings/new" className="button primary"><Icon name="schedule" size={19}/>{t('Schedule a meeting')}</a>
      </div>}
    </header>
    <div className="home-grid">
      <section className="panel">
        <div className="filters" aria-label={t('All meetings')}>
          {(['upcoming', 'invitations', 'history'] as const).map((value, index) =>
            <button key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)}>{t(['Upcoming meetings', 'Your invitations', 'History'][index]!)}</button>)}
        </div>
        {error && <Notice error>{error}</Notice>}
        {!displayed && !error && <Loading/>}
        {displayed && <MeetingRows meetings={displayed}/>}
      </section>
      <section className="panel stack link-panel">
        <span className="utility-icon"><Icon name="link" size={23}/></span>
        <h2>{t('Open a meeting link')}</h2>
        <form className="stack" onSubmit={openLink}>
          <label>{t('Meeting link')}<input name="link" dir="ltr" placeholder={`${location.origin}/m/…`} required maxLength={500} onChange={() => setInvalid(false)}/></label>
          {invalid && <Notice error>Paste a meeting link from this workspace.</Notice>}
          <button className="button secondary">{t('Open link')}<Icon name="open" size={17} className="directional"/></button>
        </form>
      </section>
    </div>
    <Notice>Meeting links and schedules are available. Live video is still in development.</Notice>
  </div>
}

function dayKey(date: Date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part, index) => index === 0 ? String(part) : String(part).padStart(2, '0')).join('-')
}

export function Calendar({ canCreate }: { canCreate: boolean }) {
  const { t, language } = usePreferences()
  const { meetings, error } = useMeetings()
  const [day, setDay] = useState(() => dayKey(new Date()))
  const [all, setAll] = useState(false)
  const calendarMeetings = meetings?.filter(meeting => meeting.startAt && (all || dayKey(new Date(meeting.startAt)) === day)).sort((a, b) => a.startAt!.localeCompare(b.startAt!))
  const selected = new Date(day + 'T12:00:00')
  const firstDay = language === 'fa' ? 6 : 1
  const weekStart = new Date(selected)
  weekStart.setDate(selected.getDate() - (selected.getDay() - firstDay + 7) % 7)
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart)
    date.setDate(weekStart.getDate() + index)
    return date
  })
  const occupied = new Set(meetings?.filter(meeting => meeting.startAt && meeting.status !== 'canceled')
    .map(meeting => dayKey(new Date(meeting.startAt!))))
  function changeDate(amount: number) {
    selected.setDate(selected.getDate() + amount)
    setDay(dayKey(selected))
  }
  return <div className="stack wide-gap">
    <header className="page-heading"><div><h1>{t('Calendar')}</h1><p className="muted"><bdi>{browserZone}</bdi></p></div>
      {canCreate && <a href="/meetings/new" className="button primary"><Icon name="schedule" size={19}/>{t('Schedule a meeting')}</a>}
    </header>
    <section className="panel stack">
      <div className="actions">
        <button className="button secondary" aria-pressed={!all} onClick={() => { setDay(dayKey(new Date())); setAll(false) }}>{t('Today')}</button>
        <button className="button secondary" aria-pressed={all} onClick={() => setAll(true)}>{t('All')}</button>
        <button className="icon-button" aria-label={t('Previous')} disabled={all} onClick={() => changeDate(-7)}><Icon name="chevron-left" className="directional" size={20}/></button>
        <input className="calendar-input" aria-label={t('Calendar')} type="date" value={day} lang={language} disabled={all} onChange={event => { if (event.target.value) setDay(event.target.value) }}/>
        <button className="icon-button" aria-label={t('Next')} disabled={all} onClick={() => changeDate(7)}><Icon name="chevron-right" className="directional" size={20}/></button>
      </div>
      {!all && <div className="week-strip">
        {week.map(date => {
          const key = dayKey(date)
          return <button className="button week-day" type="button" key={key} onClick={() => setDay(key)} aria-pressed={key === day}
            aria-label={moment(date.toISOString(), language, { dateStyle: 'full' })}>
            <small>{moment(date.toISOString(), language, { weekday: 'short' })}</small>
            <strong>{moment(date.toISOString(), language, { day: 'numeric' })}</strong>
            <span className="week-activity" data-meeting={occupied.has(key) || undefined} aria-hidden="true"/>
          </button>
        })}
      </div>}
      {error && <Notice error>{error}</Notice>}
      {!calendarMeetings && !error && <Loading/>}
      {calendarMeetings && <MeetingRows meetings={calendarMeetings} empty={all ? 'No meetings here yet.' : 'No meetings on this day.'}/>}
    </section>
  </div>
}

function localDate(value: string | null | undefined, zone: string) {
  if (!value) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(value))
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`
}

export function MeetingForm({ meeting }: { meeting?: Meeting }) {
  const { t } = usePreferences()
  const [kind, setKind] = useState<MeetingInput['kind']>(meeting?.kind ?? (new URLSearchParams(location.search).get('kind') === 'instant' ? 'instant' : 'scheduled'))
  const [zone, setZone] = useState(meeting?.timeZone ?? browserZone)
  const [nextHalfHour] = useState(() => {
    const time = new Date()
    return time.setMinutes(time.getMinutes() < 30 ? 30 : 60, 0, 0)
  })
  const [startAt, setStartAt] = useState(() => localDate(meeting ? meeting.startAt : new Date(nextHalfHour).toISOString(), zone))
  const [endAt, setEndAt] = useState(() => localDate(meeting ? meeting.endAt : new Date(nextHalfHour + 1_800_000).toISOString(), zone))
  function changeStart(value: string) {
    const previous = Date.parse(startAt + 'Z')
    const end = Date.parse(endAt + 'Z')
    const next = Date.parse(value + 'Z')
    if (Number.isFinite(next) && end > previous) setEndAt(new Date(next + end - previous).toISOString().slice(0, 16))
    setStartAt(value)
  }
  const data = useLoad<{ members: ChosenMember[] }>(meeting?.role === 'owner' ? `/meetings/${meeting.id}/members` : '')
  const [invited, setInvited] = useState<ChosenMember[]>((meeting?.inviteeIds ?? []).map(id => ({ id, displayName: id })))
  const [cohosts, setCohosts] = useState<ChosenMember[]>((meeting?.cohostIds ?? []).map(id => ({ id, displayName: id })))
  const [search, setSearch] = useState('')
  const [results, setResults] = useState<DirectoryMember[]>()
  const [searchError, setSearchError] = useState('')
  const [ambiguity, setAmbiguity] = useState(false)
  const action = useAction()
  useEffect(() => {
    if (search.trim().length < 2) return
    const controller = new AbortController()
    const timeout = setTimeout(() => {
      api<{ members: DirectoryMember[] }>(`/directory/users?q=${encodeURIComponent(search.trim())}`, 'GET', undefined, controller.signal)
        .then(result => setResults(result.members), failure => { if (!controller.signal.aborted) setSearchError(failure.message) })
    }, 220)
    return () => { clearTimeout(timeout); controller.abort() }
  }, [search])
  function submit(event: FormEvent<HTMLFormElement>) {
    const form = fields(event)
    void action.run(async () => {
      let start: string | null = null
      let end: string | null = null
      if (kind === 'scheduled') {
        try {
          const { scheduleInstant } = await import('../../../packages/contracts/scheduling')
          const value = form.get('disambiguation')
          const disambiguation = value === 'earlier' || value === 'later' ? value : 'reject'
          start = meeting?.startAt && startAt === localDate(meeting.startAt, meeting.timeZone) && zone === meeting.timeZone
            ? meeting.startAt : scheduleInstant(startAt, zone, disambiguation)
          end = meeting?.endAt && endAt === localDate(meeting.endAt, meeting.timeZone) && zone === meeting.timeZone
            ? meeting.endAt : scheduleInstant(endAt, zone, disambiguation)
        } catch {
          setAmbiguity(true)
          throw new Error('Choose a valid start and end time for this time zone.')
        }
      }
      const payload: MeetingInput = {
        kind, timeZone: zone, startAt: start, endAt: end, title: String(form.get('title') ?? ''),
        description: String(form.get('description') ?? ''), allowGuests: form.get('guests') === 'on',
        inviteeIds: invited.map(member => member.id), cohostIds: cohosts.map(member => member.id),
      }
      const saved = meeting
        ? await api<Meeting>(`/meetings/${meeting.id}`, 'PATCH', { ...payload, version: meeting.version })
        : await api<Meeting>('/meetings', 'POST', payload)
      location.assign(`/meetings/${saved.id}`)
    })
  }
  function add(member: DirectoryMember, cohost: boolean) {
    setInvited(current => cohost ? current.filter(item => item.id !== member.id) : [...current.filter(item => item.id !== member.id), member])
    setCohosts(current => cohost ? [...current.filter(item => item.id !== member.id), member] : current.filter(item => item.id !== member.id))
  }
  const currentName = (member: ChosenMember) => data.data?.members.find(item => item.id === member.id)?.displayName ?? (member.displayName === member.id ? t('Member') : member.displayName)
  return <div className="stack wide-gap">
    <h1>{t(meeting ? 'Edit meeting' : kind === 'instant' ? 'New meeting' : 'Schedule a meeting')}</h1>
    <form className="stack" onSubmit={submit}>
      <div className="two-column schedule-grid">
        <div className="panel stack">
          <label>{t('Title')}<input defaultValue={meeting?.title} name="title" required maxLength={120}/></label>
          <label>{t('Description')}<textarea defaultValue={meeting?.description} name="description" rows={3} maxLength={2000}/></label>
          <div className="two-column">
            <label>{t('Meeting type')}<select value={kind} onChange={event => setKind(event.target.value as MeetingInput['kind'])}>
              <option value="scheduled">{t('Scheduled')}</option><option value="instant">{t('Instant')}</option>
            </select></label>
            <label>{t('Time zone')}<input name="zone" list="zones" value={zone} onChange={event => setZone(event.target.value)} dir="ltr" required maxLength={80}/>
              <datalist id="zones">{[...new Set(['UTC', browserZone, ...Intl.supportedValuesOf('timeZone')])].map(value => <option value={value} key={value}/>)}</datalist>
            </label>
          </div>
          {kind === 'scheduled' && <div className="two-column">
            <label>{t('Starts')}<input type="datetime-local" value={startAt} onChange={event => changeStart(event.target.value)} required/></label>
            <label>{t('Ends')}<input type="datetime-local" value={endAt} onChange={event => setEndAt(event.target.value)} required/></label>
          </div>}
          {kind === 'scheduled' && ambiguity && <label>{t('Choose which occurrence of this local time to use.')}
            <select name="disambiguation"><option value="reject">{t('Require an unambiguous time')}</option><option value="earlier">{t('Earlier occurrence')}</option><option value="later">{t('Later occurrence')}</option></select>
          </label>}
          <label className="checkbox"><input name="guests" type="checkbox" defaultChecked={meeting?.allowGuests ?? true}/>{t('Allow guests to request access')}</label>
        </div>
        <div className="panel">
          <fieldset className="stack member-picker">
            <legend>{t('Invite members')}</legend>
            <label>{t('Search members')}<div className="search-field"><Icon name="search" size={18}/><input value={search} onChange={event => { setResults(undefined); setSearchError(''); setSearch(event.target.value) }} maxLength={80}/></div></label>
            <p className="fine muted">{t('Invite up to 50 members and add up to 10 co-hosts.')}</p>
            {searchError && <Notice error>{searchError}</Notice>}
            {results?.length === 0 && <p className="muted">{t('No matching members.')}</p>}
            {results?.map(member => <div className="account-row" key={member.id}><span><bdi>{member.displayName}</bdi><small className="muted"><bdi>{member.username}</bdi></small></span>
              <div className="actions"><button type="button" className="button secondary" disabled={invited.length >= 50 || invited.some(item => item.id === member.id)} onClick={() => add(member, false)}>{t('Invite')}</button>
                <button type="button" className="button secondary" disabled={cohosts.length >= 10 || cohosts.some(item => item.id === member.id)} onClick={() => add(member, true)}>{t('Add co-host')}</button></div>
            </div>)}
            <div className="two-column">
              {([['Your invitations', invited, setInvited], ['Co-hosts', cohosts, setCohosts]] as const).map(([title, people, change]) => people.length > 0 &&
                <div className="stack" key={title}><h3>{t(title)}</h3>{people.map(member => <div className="account-row" key={member.id}>
                  <bdi>{currentName(member)}</bdi><button type="button" className="button quiet" onClick={() => change(current => current.filter(item => item.id !== member.id))}>{t('Remove')}</button>
                </div>)}</div>)}
            </div>
          </fieldset>
        </div>
      </div>
      {action.error && <Notice error>{action.error}</Notice>}
      <div className="actions">
        <button className="button primary" disabled={action.busy}>{t(meeting ? 'Save meeting' : 'Create meeting')}</button>
        <a className="button quiet" href={meeting ? `/meetings/${meeting.id}` : '/home'}>{t(meeting ? 'Cancel edit' : 'Return home')}</a>
      </div>
      {!meeting && <p className="fine muted">{t('After you save, you can share the meeting link.')}</p>}
    </form>
  </div>
}

export function MeetingDetail({ id, edit }: { id: string; edit: boolean }) {
  const { t, language } = usePreferences()
  const lookup = useLoad<Meeting>(`/meetings/${id}`)
  const members = useLoad<{ members: ChosenMember[] }>(
    lookup.data && lookup.data.role !== 'invitee' && !(edit && lookup.data.role === 'owner' && lookup.data.status === 'scheduled') ? `/meetings/${id}/members` : '',
  )
  const [copied, setCopied] = useState(false)
  const [command, setCommand] = useState<'cancel' | 'rotate-link'>()
  const confirmation = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (command) confirmation.current?.showModal()
  }, [command])
  const action = useAction()
  if (lookup.error) return <Notice error>{lookup.error}</Notice>
  if (!lookup.data) return <Loading/>
  const meeting = lookup.data
  const editable = meeting.role === 'owner' && meeting.status === 'scheduled'
  if (edit && editable) return <MeetingForm meeting={meeting}/>
  const path = `/m/${meeting.slug}`
  const shareLink = new URL(path, location.origin).href
  const change = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!command) return
    confirmation.current?.close()
    void action.run(async () => {
      const changed = await api<Meeting>(`/meetings/${id}/${command}`, 'POST')
      lookup.replace(changed)
      setCopied(false)
    })
  }
  return <div className="stack wide-gap">
    <header className="page-heading"><div><span className={`status ${meeting.status === 'canceled' ? 'negative' : ''}`}>{t(statusLabel[meeting.status])}</span><h1><bdi>{meeting.title}</bdi></h1></div>
      {editable && <a className="button secondary" href={`/meetings/${id}/edit`}>{t('Edit meeting')}</a>}</header>
    <div className="two-column schedule-grid">
      <div className="panel stack wide-gap">
        <div><h2>{t('Meeting details')}</h2>
          {meeting.startAt && meeting.endAt ? <p className="date-line"><Icon name="clock" size={18}/>
            <time dateTime={meeting.startAt}>{moment(meeting.startAt, language, { dateStyle: 'medium', timeStyle: 'short', timeZone: meeting.timeZone })}</time>
            <span>–</span><time dateTime={meeting.endAt}>{moment(meeting.endAt, language, { dateStyle: 'medium', timeStyle: 'short', timeZone: meeting.timeZone })}</time>
            <bdi className="muted">{meeting.timeZone}</bdi>
          </p> : <p className="muted">{t('Instant')}</p>}
          {meeting.description && <p className="description"><bdi>{meeting.description}</bdi></p>}
        </div>
        <div className="stack">
          {meeting.status === 'canceled' ? <Notice>Canceled meetings remain visible in your history.</Notice> :
            <label>{t('Meeting link')}<input value={shareLink} dir="ltr" readOnly onFocus={event => event.currentTarget.select()}/></label>}
          <div className="actions">
            {meeting.status !== 'canceled' && <>
              <a className="button primary" href={path}>{t('Open meeting page')}</a>
              <button className="button secondary" disabled={action.busy} onClick={() => void action.run(async () => {
                try {
                  await navigator.clipboard.writeText(shareLink)
                } catch {
                  throw new Error('The link could not be copied. Select and copy it manually.')
                }
                setCopied(true)
              })}><Icon name="copy" size={17}/>{t(copied ? 'Link copied' : 'Copy link')}</button>
            </>}
            {meeting.startAt && <a className="button secondary" download href={`/api/v1/meetings/${id}/calendar.ics`}><Icon name="calendar-file" size={17}/>{t('Calendar file')}</a>}
          </div>
        </div>
        {editable && <div className="actions"><button className="button secondary" disabled={action.busy} onClick={() => setCommand('rotate-link')}>{t('Rotate link')}</button>
          <button className="button danger" disabled={action.busy} onClick={() => setCommand('cancel')}>{t('Cancel meeting')}</button></div>}
        {action.error && <Notice error>{action.error}</Notice>}
      </div>
      {meeting.role !== 'invitee' && <section className="panel stack">
        <h2>{t('Participants')}</h2>
        {members.error && <Notice error>{members.error}</Notice>}
        {!members.data && !members.error && <Loading/>}
        {members.data?.members.length === 0 && <p className="muted">{t('No invitees or co-hosts yet.')}</p>}
        {members.data?.members.map(member => <div className="account-row" key={member.id}>
          <span className="participant"><span className="avatar"><Icon name="person"/></span><bdi>{member.displayName}</bdi></span>
          <span className="status">{t(meeting.cohostIds?.includes(member.id) ? 'Co-host' : 'Invitee')}</span>
        </div>)}
      </section>}
    </div>
    {command && <dialog ref={confirmation} className="panel meeting-confirm" aria-labelledby="meeting-confirm-title" onClose={() => setCommand(undefined)}>
      <form className="stack" onSubmit={change}>
        <h2 id="meeting-confirm-title">{t(command === 'cancel' ? 'Are you sure you want to cancel this meeting?' : 'The old meeting link will stop working. Continue?')}</h2>
        <p><bdi>{meeting.title}</bdi></p>
        {command === 'cancel' && <p className="muted">{t('The meeting link will stop working for everyone invited.')}</p>}
        <div className="actions">
          <button type="button" className="button secondary" onClick={() => confirmation.current?.close()}>{t('Go back')}</button>
          <button className={command === 'cancel' ? 'button danger' : 'button primary'}>{t(command === 'cancel' ? 'Cancel meeting' : 'Rotate link')}</button>
        </div>
      </form>
    </dialog>}
  </div>
}

type JoinContext = { decision: string; status: Meeting['status']; allowGuests: boolean; title: string | null; startAt: string | null }
function stopTracks(stream: MediaStream | null) { stream?.getTracks().forEach(track => track.stop()) }

function DevicePreview() {
  const { t } = usePreferences()
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [deviceError, setDeviceError] = useState('')
  const [busy, setBusy] = useState(false)
  const current = useRef<MediaStream | null>(null)
  const active = useRef(false)
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    active.current = true
    return () => { active.current = false; stopTracks(current.current); current.current = null }
  }, [])
  useEffect(() => { if (video.current) video.current.srcObject = stream }, [stream])
  async function preview() {
    if (current.current) {
      stopTracks(current.current)
      current.current = null
      setStream(null)
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setDeviceError('Your browser needs a secure connection to access your devices.')
      return
    }
    setBusy(true)
    setDeviceError('')
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true, video: true })
      if (!active.current) { stopTracks(media); return }
      current.current = media
      setStream(media)
    } catch (error) {
      if (active.current) setDeviceError(error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'Camera or microphone permission was denied.' : 'Your camera or microphone could not be opened.')
    } finally { if (active.current) setBusy(false) }
  }
  return <section className="panel stack">
    <h2>{t('Video and audio preview')}</h2>
    <div className="preview">
      {stream ? <video ref={video} autoPlay playsInline muted aria-label={t('Camera')}/> : <Icon name="video-off" size={36}/>}
    </div>
    {deviceError && <Notice error>{deviceError}</Notice>}
    <button className="button secondary" disabled={busy} onClick={() => void preview()}>{t(stream ? 'Stop preview' : 'Enable preview')}</button>
  </section>
}

export function Join({ slugValue, signedIn }: { slugValue: string; signedIn: boolean }) {
  const { t, language } = usePreferences()
  const lookup = useLoad<JoinContext>(`/join/${slugValue}`)
  const ended = lookup.data?.status === 'canceled' || lookup.data?.status === 'ended'
  const canPreview = lookup.data && !ended && lookup.data.decision !== 'DENIED'
  return <div className="public-layout">
    <PublicHeader/>
    <main id="main" className={canPreview ? 'join-layout has-preview two-column' : 'join-layout stack wide-gap'}>
      <div className="panel stack">
        <span className="utility-icon"><Icon name="video" size={25}/></span>
        <h1>{lookup.data?.title ? <bdi>{lookup.data.title}</bdi> : t(lookup.error || ended ? 'Meeting unavailable' : 'Meeting details')}</h1>
        {lookup.data?.startAt && <time className="muted" dateTime={lookup.data.startAt}>{moment(lookup.data.startAt, language, { dateStyle: 'medium', timeStyle: 'short' })}</time>}
        {lookup.error && <Notice error>{lookup.error}</Notice>}
        {!lookup.data && !lookup.error && <Loading/>}
        {ended ? <Notice>This meeting link has expired or been canceled.</Notice> : lookup.data &&
          <Notice>{lookup.data.decision === 'DENIED' ? 'Guest entry is disabled for this meeting.' : 'Live conferencing is unavailable in this build.'}</Notice>}
        <div className="actions">
          {signedIn ? <a href="/home" className="button secondary">{t('Return home')}</a> :
            <a href={`/login?next=${encodeURIComponent(location.pathname)}`} className="button primary">{t('Sign in')}</a>}
        </div>
      </div>
      {canPreview && <DevicePreview/>}
    </main>
  </div>
}
