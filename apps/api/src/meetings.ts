import { BadRequestException, ConflictException, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import { randomBytes, randomUUID } from 'node:crypto'
import type { PoolClient } from 'pg'
import { evaluateJoin, validateSchedule, type Meeting, type MeetingInput } from '../../../packages/contracts/meetings'
import { audit, db, transaction, type TransactionGuard } from './db'
import { denied } from './input'

type MeetingRow = Omit<Meeting, 'startAt' | 'endAt'> & { startAt: Date | null; endAt: Date | null; occurrenceId: string }
const columns = `m.id, m.title, m.description, m.kind, m.time_zone AS "timeZone", m.allow_guests AS "allowGuests", m.version,
  o.id AS "occurrenceId", o.slug, o.status, o.scheduled_start AS "startAt", o.scheduled_end AS "endAt", member.role`
const tables = `meetings m JOIN meeting_occurrences o ON o.meeting_id=m.id
  JOIN meeting_members member ON member.occurrence_id=o.id AND member.user_id=$1 AND member.revoked_at IS NULL`
const projection = ({ occurrenceId: _, startAt, endAt, ...meeting }: MeetingRow): Meeting => ({
  ...meeting, startAt: startAt?.toISOString() ?? null, endAt: endAt?.toISOString() ?? null,
})

export async function listMeetings(user: string, after: string | null) {
  const { rows } = await db.query<MeetingRow>(`SELECT ${columns} FROM ${tables}
    WHERE ($2::uuid IS NULL OR m.id>$2) ORDER BY m.id LIMIT 51`, [user, after])
  return { meetings: rows.slice(0, 50).map(projection), next: rows.length > 50 ? rows[49]!.id : null }
}

export async function meetingDetail(user: string, id: string, connection?: PoolClient, lock = false) {
  const client = connection ?? db
  const { rows: [row] } = await client.query<MeetingRow>(`SELECT ${columns} FROM ${tables} WHERE m.id=$2 ${lock ? 'FOR UPDATE OF m,o' : ''}`, [user, id])
  if (!row) throw new NotFoundException('Meeting not found.')
  const meeting = projection(row)
  if (row.role !== 'invitee') {
    const { rows } = await client.query<{ user_id: string; role: 'cohost' | 'invitee' }>(
      "SELECT user_id,role FROM meeting_members WHERE occurrence_id=$1 AND revoked_at IS NULL AND role<>'owner' ORDER BY user_id", [row.occurrenceId])
    meeting.inviteeIds = rows.filter(member => member.role === 'invitee').map(member => member.user_id)
    meeting.cohostIds = rows.filter(member => member.role === 'cohost').map(member => member.user_id)
  }
  return { meeting, occurrenceId: row.occurrenceId }
}

export async function listMeetingMembers(user: string, id: string) {
  const { rows } = await db.query<{ id: string | null; displayName: string | null }>(`
    SELECT u.id,u.display_name AS "displayName" FROM ${tables}
    LEFT JOIN meeting_members assigned ON assigned.occurrence_id=o.id AND assigned.revoked_at IS NULL AND assigned.role<>'owner'
    LEFT JOIN users u ON u.id=assigned.user_id
    WHERE m.id=$2 AND member.role IN ('owner','cohost')
    ORDER BY u.id`, [user, id])
  if (!rows.length) throw new NotFoundException()
  return { members: rows[0]!.id ? rows : [] }
}

async function ownerMeeting(connection: PoolClient, user: string, id: string) {
  const actor = await connection.query("SELECT id FROM users WHERE id=$1 AND status='active' FOR SHARE", [user])
  if (!actor.rowCount) throw denied()
  const result = await meetingDetail(user, id, connection, true)
  if (result.meeting.role !== 'owner') throw denied()
  if (result.meeting.status !== 'scheduled') throw new ConflictException('Only scheduled or unstarted meetings can be changed.')
  return result
}

async function replaceMembers(connection: PoolClient, occurrenceId: string, owner: string, input: Pick<MeetingInput, 'inviteeIds' | 'cohostIds'>) {
  const cohosts = new Set(input.cohostIds)
  const ids = [...new Set([...input.inviteeIds, ...cohosts])].filter(id => id !== owner).sort()
  const members = await connection.query("SELECT id FROM users WHERE id=ANY($1::uuid[]) AND status='active'", [ids])
  if (members.rowCount !== ids.length) throw new BadRequestException('Choose active workspace members.')
  await connection.query("UPDATE meeting_members SET revoked_at=now() WHERE occurrence_id=$1 AND role<>'owner' AND revoked_at IS NULL AND NOT(user_id=ANY($2::uuid[]))", [occurrenceId, ids])
  await connection.query(`INSERT INTO meeting_members(occurrence_id,user_id,role)
    SELECT $1, ids.user_id, CASE WHEN ids.user_id=ANY($3::uuid[]) THEN 'cohost' ELSE 'invitee' END FROM unnest($2::uuid[]) ids(user_id)
    ON CONFLICT(occurrence_id,user_id) DO UPDATE SET role=excluded.role,revoked_at=NULL`, [occurrenceId, ids, [...cohosts]])
}

function requireSchedule(input: Parameters<typeof validateSchedule>[0]) {
  if (!validateSchedule(input)) throw new BadRequestException('Scheduled meetings need an end time after their start time.')
}

export async function createMeeting(user: string, input: MeetingInput, authorize?: TransactionGuard) {
  requireSchedule(input)
  return transaction(async connection => {
    await authorize?.(connection)
    const owner = await connection.query("SELECT id FROM users WHERE id=$1 AND status='active' AND can_create_meetings FOR SHARE", [user])
    if (!owner.rowCount) throw denied()
    const { rows: [row] } = await connection.query<{ id: string }>(
      'INSERT INTO meetings(owner_user_id,title,description,kind,time_zone,allow_guests) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
      [user, input.title, input.description, input.kind, input.timeZone, input.allowGuests])
    const id = row!.id
    const { rows: [occurrence] } = await connection.query<{ id: string }>(
      'INSERT INTO meeting_occurrences(meeting_id,slug,room_name,scheduled_start,scheduled_end) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [id, randomBytes(16).toString('base64url'), `occ-${randomUUID().replaceAll('-', '')}`, input.startAt, input.endAt])
    await connection.query("INSERT INTO meeting_members VALUES ($1,$2,'owner',NULL)", [occurrence!.id, user])
    await replaceMembers(connection, occurrence!.id, user, input)
    await audit(connection, user, 'meeting.create', id)
    return (await meetingDetail(user, id, connection)).meeting
  })
}

export async function updateMeeting(user: string, id: string, version: number,
  input: MeetingInput | Omit<MeetingInput, 'inviteeIds' | 'cohostIds'>, authorize?: TransactionGuard) {
  requireSchedule(input)
  return transaction(async connection => {
    await authorize?.(connection)
    const { meeting, occurrenceId } = await ownerMeeting(connection, user, id)
    if (meeting.version !== version) throw new ConflictException('This meeting changed. Reload it before saving.')
    await connection.query('UPDATE meetings SET title=$2,description=$3,kind=$4,time_zone=$5,allow_guests=$6,version=version+1 WHERE id=$1',
      [id, input.title, input.description, input.kind, input.timeZone, input.allowGuests])
    await connection.query('UPDATE meeting_occurrences SET scheduled_start=$2,scheduled_end=$3,generation=generation+1 WHERE id=$1',
      [occurrenceId, input.startAt, input.endAt])
    if ('inviteeIds' in input) await replaceMembers(connection, occurrenceId, user, input)
    await audit(connection, user, 'meeting.update', id)
    return (await meetingDetail(user, id, connection)).meeting
  })
}

export async function changeMeeting(user: string, id: string, action: 'cancel' | 'rotate-link', authorize?: TransactionGuard) {
  return transaction(async connection => {
    await authorize?.(connection)
    const { occurrenceId } = await ownerMeeting(connection, user, id)
    if (action === 'cancel') {
      await connection.query("UPDATE meeting_occurrences SET status='canceled',generation=generation+1 WHERE id=$1", [occurrenceId])
    } else {
      await connection.query('UPDATE meeting_occurrences SET slug=$2,generation=generation+1 WHERE id=$1', [occurrenceId, randomBytes(16).toString('base64url')])
    }
    await connection.query('UPDATE meetings SET version=version+1 WHERE id=$1', [id])
    await audit(connection, user, `meeting.${action}`, id)
    return (await meetingDetail(user, id, connection)).meeting
  })
}

export async function changeMember(user: string, id: string, memberId: string, role: 'invitee' | 'cohost', remove: boolean, preserveOtherRole = false, authorize?: TransactionGuard) {
  return transaction(async connection => {
    await authorize?.(connection)
    const { meeting, occurrenceId } = await ownerMeeting(connection, user, id)
    const otherMembers = role === 'invitee' ? meeting.cohostIds : meeting.inviteeIds
    if (!remove && preserveOtherRole && otherMembers?.includes(memberId)) {
      throw new ConflictException('Remove the existing meeting role before assigning a different role.')
    }
    if (memberId === user) throw denied()
    const inviteeIds = (meeting.inviteeIds ?? []).filter(member => member !== memberId)
    const cohostIds = (meeting.cohostIds ?? []).filter(member => member !== memberId)
    if (remove) {
      if (!(role === 'invitee' ? meeting.inviteeIds : meeting.cohostIds)?.includes(memberId)) throw new NotFoundException()
    } else {
      const collection = role === 'invitee' ? inviteeIds : cohostIds
      if (collection.length === (role === 'invitee' ? 50 : 10)) throw new BadRequestException('This meeting has reached its member limit.')
      collection.push(memberId)
    }
    await replaceMembers(connection, occurrenceId, user, { inviteeIds, cohostIds })
    await connection.query('UPDATE meetings SET version=version+1 WHERE id=$1', [id])
    await audit(connection, user, `meeting.${role}-${remove ? 'remove' : 'set'}`, id)
    return (await meetingDetail(user, id, connection)).meeting
  })
}

export async function findDirectory(search: string, user: string) {
  const pattern = search.replace(/[\\%_]/g, character => `\\${character}`)
  const { rows } = await db.query(`
    SELECT id, username, display_name AS "displayName" FROM users WHERE status='active' AND id<>$1
      AND (display_name ILIKE $2 OR username ILIKE $2)
    ORDER BY display_name, id LIMIT 15`, [user, `%${pattern}%`])
  return { members: rows }
}

export async function joinContext(slug: string, userId: string | null) {
  const { rows: [row] } = await db.query<{
    id: string; title: string; status: Meeting['status']; role: Meeting['role'] | null; allowGuests: boolean; startAt: Date | null
  }>(`
    SELECT m.id,m.title,o.status,member.role,(m.allow_guests AND wp.allow_guests) AS "allowGuests",o.scheduled_start AS "startAt"
    FROM meeting_occurrences o JOIN meetings m ON m.id=o.meeting_id
    JOIN workspace_policy wp ON wp.singleton
    LEFT JOIN meeting_members member ON member.occurrence_id=o.id AND member.user_id=$2 AND member.revoked_at IS NULL
    WHERE o.slug=$1`, [slug, userId])
  if (!row) throw new NotFoundException('Meeting link not found.')
  return {
    decision: evaluateJoin({ status: row.status, role: row.role, identity: userId ? 'member' : 'guest', allowGuests: row.allowGuests, banned: false }),
    status: row.status, allowGuests: row.allowGuests, startAt: row.role ? row.startAt?.toISOString() ?? null : null,
    title: row.role ? row.title : null, meetingId: row.role ? row.id : null, conferencingAvailable: false,
  }
}

export async function startMeeting(user: string, id: string) {
  const { meeting } = await meetingDetail(user, id)
  if (meeting.role !== 'owner') throw denied()
  if (meeting.status !== 'scheduled') throw new ConflictException('This meeting cannot start.')
  throw new ServiceUnavailableException({
    code: 'CONFERENCING_UNAVAILABLE',
    message: 'Live conferencing is unavailable in this build.',
  })
}
