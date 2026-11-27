import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { calendarFile, evaluateJoin, validateSchedule, type Meeting, type MeetingInput } from '../packages/contracts/meetings'
import { scheduleInstant } from '../packages/contracts/scheduling'

test('only authenticated active invited identities bypass the lobby', () => {
  const base = { status: 'active', allowGuests: true, banned: false } as const
  assert.equal(evaluateJoin({ ...base, identity: 'guest', role: null }), 'LOBBY_REQUIRED')
  assert.equal(evaluateJoin({ ...base, identity: 'guest', role: 'invitee' }), 'LOBBY_REQUIRED')
  assert.equal(evaluateJoin({ ...base, identity: 'member', role: null }), 'LOBBY_REQUIRED')
  assert.equal(evaluateJoin({ ...base, identity: 'member', role: 'invitee' }), 'DIRECT_PARTICIPANT')
  assert.equal(evaluateJoin({ ...base, identity: 'member', role: 'cohost' }), 'MODERATOR_DIRECT')
  assert.equal(evaluateJoin({ ...base, identity: 'member', role: 'owner' }), 'MODERATOR_DIRECT')
})

test('policy denies canceled, disabled, banned and prohibited guests and waits before activation', () => {
  const base = { identity: 'member', role: 'invitee', allowGuests: true, banned: false } as const
  assert.equal(evaluateJoin({ ...base, status: 'scheduled' }), 'WAIT_FOR_HOST')
  assert.equal(evaluateJoin({ ...base, status: 'starting' }), 'WAIT_FOR_HOST')
  assert.equal(evaluateJoin({ ...base, status: 'canceled' }), 'DENIED')
  assert.equal(evaluateJoin({ ...base, status: 'ended' }), 'DENIED')
  assert.equal(evaluateJoin({ ...base, status: 'active', identity: 'disabled' }), 'DENIED')
  assert.equal(evaluateJoin({ ...base, status: 'active', banned: true }), 'DENIED')
  assert.equal(evaluateJoin({ ...base, status: 'scheduled', identity: 'guest', allowGuests: false }), 'DENIED')
})

test('time zone conversion rejects DST gaps and requires explicit overlap choice', () => {
  assert.throws(() => scheduleInstant('2026-03-08T02:30', 'America/New_York'))
  assert.throws(() => scheduleInstant('2026-03-08T02:30', 'America/New_York', 'later'))
  assert.throws(() => scheduleInstant('2026-11-01T01:30', 'America/New_York'))
  assert.equal(scheduleInstant('2026-11-01T01:30', 'America/New_York', 'earlier'), '2026-11-01T05:30:00Z')
  assert.equal(scheduleInstant('2026-11-01T01:30', 'America/New_York', 'later'), '2026-11-01T06:30:00Z')
  assert.equal(scheduleInstant('2026-12-06T10:30', 'Asia/Tehran'), '2026-12-06T07:00:00Z')
})

test('schedules need increasing instants and instant meetings omit their times', () => {
  const base: MeetingInput = { title: 'Planning', description: '', kind: 'scheduled', timeZone: 'UTC', allowGuests: true, inviteeIds: [], cohostIds: [], startAt: '2026-11-27T09:00:00Z', endAt: '2026-11-27T10:00:00Z' }
  assert.equal(validateSchedule(base), true)
  assert.equal(validateSchedule({ ...base, endAt: base.startAt }), false)
  assert.equal(validateSchedule({ ...base, kind: 'instant' }), false)
  assert.equal(validateSchedule({ ...base, kind: 'instant', startAt: null, endAt: null }), true)
})

test('calendar exports preserve UTC, sequence and cancellation and safely fold multibyte text', () => {
  const meeting: Meeting = {
    id: 'meeting-id', slug: 'link-id', title: `جلسه، تیم ${'آ'.repeat(50)}\nEND:VEVENT`,
    description: 'A, B; C', kind: 'scheduled', allowGuests: true, status: 'canceled',
    timeZone: 'Asia/Tehran', startAt: '2026-11-27T09:00:00Z', endAt: '2026-11-27T09:30:00Z', version: 2, role: 'owner',
  }
  const result = calendarFile(meeting, 'https://meet.example.org', new Date('2026-11-20T09:00:00Z'))
  const unfolded = result.replaceAll('\r\n ', '')
  assert.match(unfolded, /\r\nUID:meeting-id@meet\.example\.org\r\n/)
  assert.match(unfolded, /\r\nDTSTART:20261127T090000Z\r\n/)
  assert.match(unfolded, /\r\nDESCRIPTION:A\\, B\\; C\r\n/)
  assert.match(unfolded, /\\nEND:VEVENT\r\nDESCRIPTION/)
  assert.match(unfolded, /\r\nSEQUENCE:1\r\n/)
  assert.match(unfolded, /\r\nSTATUS:CANCELLED\r\n/)
  assert(result.split('\r\n').every(line => Buffer.byteLength(line) <= 75))
})
