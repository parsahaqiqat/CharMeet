import { z } from 'zod'
import { Temporal } from '@js-temporal/polyfill'

export const uuid = z.uuid()
export const slug = z.string().regex(/^[A-Za-z0-9_-]{22}$/)
export const username = z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9_.-]{2,39}$/)
export const displayName = z.string().trim().min(1).max(80).regex(/^[^\u0000-\u001f\u007f]+$/u)
export const password = z.string().min(14).max(128).refine(value => !/^(password|qwerty|admin|letmein|1234567890)/i.test(value), 'Choose a less predictable password')
export const loginInput = z.strictObject({ username, password: z.string().min(1).max(128) })
export const userInput = z.strictObject({
  username, displayName, email: z.email().trim().toLowerCase().max(254), password,
  role: z.enum(['admin', 'member']).default('member'),
})
export const timeZone = z.string().min(1).max(80).refine(value => {
  try {
    return !value.startsWith('+') && !value.startsWith('-') && Boolean(new Intl.DateTimeFormat('en', { timeZone: value }))
  } catch {
    return false
  }
}, 'Enter a valid IANA time zone')
export const meetingInput = z.strictObject({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).default(''),
  kind: z.enum(['instant', 'scheduled']),
  startAt: z.iso.datetime().nullable(),
  endAt: z.iso.datetime().nullable(),
  timeZone,
  allowGuests: z.boolean(),
  inviteeIds: z.array(uuid).max(50).default([]),
  cohostIds: z.array(uuid).max(10).default([]),
})
export type MeetingInput = z.infer<typeof meetingInput>
export type MeetingStatus = 'scheduled' | 'starting' | 'active' | 'ended' | 'canceled'
export type MeetingRole = 'owner' | 'cohost' | 'invitee'
export type JoinDecision = 'WAIT_FOR_HOST' | 'LOBBY_REQUIRED' | 'DENIED' | 'DIRECT_PARTICIPANT' | 'MODERATOR_DIRECT'
export type Meeting = Pick<MeetingInput, 'title' | 'description' | 'kind' | 'startAt' | 'endAt' | 'timeZone' | 'allowGuests'> & {
  id: string
  slug: string
  status: MeetingStatus
  version: number
  role: MeetingRole
  inviteeIds?: string[]
  cohostIds?: string[]
}
export type Account = {
  id: string
  username: string
  displayName: string
  role: 'admin' | 'member'
  canCreateMeetings: boolean
  nextStep: 'change-password' | 'setup-mfa' | null
}
export type ManagedAccount = Omit<Account, 'nextStep'> & { email: string; status: 'active' | 'disabled' }

export function validateSchedule(input: MeetingInput) {
  if (input.kind === 'instant') return input.startAt === null && input.endAt === null
  return Boolean(input.startAt && input.endAt && Date.parse(input.endAt) > Date.parse(input.startAt))
}

export function scheduleInstant(local: string, zone: string, disambiguation: 'reject' | 'earlier' | 'later' = 'reject') {
  const wallTime = Temporal.PlainDateTime.from(local)
  const zoned = wallTime.toZonedDateTime(zone, { disambiguation })
  if (!zoned.toPlainDateTime().equals(wallTime)) throw new RangeError('This local time does not exist')
  return zoned.toInstant().toString()
}

export function evaluateJoin(input: {
  status: MeetingStatus
  role: MeetingRole | null
  identity: 'member' | 'guest' | 'disabled'
  allowGuests: boolean
  banned: boolean
}): JoinDecision {
  const { status, role, identity, allowGuests, banned } = input
  if (status === 'ended' || status === 'canceled' || banned || identity === 'disabled') return 'DENIED'
  if (identity === 'guest' && !allowGuests) return 'DENIED'
  if (status !== 'active') return 'WAIT_FOR_HOST'
  if (identity === 'member' && (role === 'owner' || role === 'cohost')) return 'MODERATOR_DIRECT'
  if (identity === 'member' && role === 'invitee') return 'DIRECT_PARTICIPANT'
  return 'LOBBY_REQUIRED'
}

function escapeCalendarText(value: string) {
  return value.replaceAll('\\', '\\\\').replace(/\r\n|\r|\n/g, '\\n').replaceAll(',', '\\,').replaceAll(';', '\\;')
}

function foldCalendarLine(value: string) {
  const lines = ['']
  let bytes = 0
  const encoder = new TextEncoder()
  for (const character of value) {
    const length = encoder.encode(character).length
    if (bytes + length > 75) {
      lines.push(' ')
      bytes = 1
    }
    lines[lines.length - 1] += character
    bytes += length
  }
  return lines.join('\r\n')
}

export function calendarFile(meeting: Meeting, origin: string, now = new Date()) {
  if (!meeting.startAt || !meeting.endAt) throw new RangeError('This meeting has no schedule')
  const timestamp = (value: string) => new Date(value).toISOString().replace(/[-:]|\.\d{3}/g, '')
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Chartaab//CharMeet//EN',
    'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${meeting.id}@${new URL(origin).hostname}`,
    `DTSTAMP:${timestamp(now.toISOString())}`,
    `DTSTART:${timestamp(meeting.startAt)}`, `DTEND:${timestamp(meeting.endAt)}`,
    `SEQUENCE:${meeting.version - 1}`,
    `SUMMARY:${escapeCalendarText(meeting.title)}`,
    `DESCRIPTION:${escapeCalendarText(meeting.description)}`,
    `URL:${new URL(`/m/${meeting.slug}`, origin).href}`,
    `STATUS:${meeting.status === 'canceled' ? 'CANCELLED' : 'CONFIRMED'}`,
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map(foldCalendarLine).join('\r\n')
}
