import 'reflect-metadata'
import fastifyCookie from '@fastify/cookie'
import fastifyRateLimit from '@fastify/rate-limit'
import {
  BadRequestException, Controller, Get, HttpException, Module, NotFoundException, Post, Patch, Put, Delete, Req, Res,
} from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { calendarFile, displayName, loginInput, meetingInput, password, slug, userInput, uuid } from '../../../packages/contracts/meetings'
import {
  changePassword, changeProfile, confirmMfa, createAccount, disableMfa, finishLogin, listSessions, login, logout, lookupSession,
  managedAccounts, requireAdmin, requireSession, resetAccountPassword, revokeSession, setAccountStatus, setCreationPermission, setupMfa, toAccount,
} from './auth'
import { db } from './db'
import { createApiKey, createApiMeeting, listApiKeys, revokeApiKey } from './api-keys'
import { origin, parse } from './input'
import { McpRoutes, mcpExternalPost } from './mcp/routes'
import { getWorkspacePolicy, updateWorkspacePolicy } from './policy'
import { changeMeeting, changeMember, createMeeting, findDirectory, joinContext, listMeetingMembers, listMeetings, meetingDetail, startMeeting, updateMeeting } from './meetings'

const code = z.strictObject({
  code: z.string().trim().min(6).max(16).transform(value =>
    value.replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 0xf))),
})
const change = z.strictObject({ current: loginInput.shape.password, password })
const reset = z.strictObject({ password })
const update = meetingInput.extend({ version: z.number().int().positive() })
const invite = z.strictObject({ userId: uuid })
const path = (request: FastifyRequest, key: string) => (request.params as Record<string, string>)[key]
const id = (request: FastifyRequest, key = 'id') => parse(uuid, path(request, key))
const after = (request: FastifyRequest) => parse(uuid.optional(), (request.query as Record<string, unknown>).after) ?? null

@Controller('api/v1')
class Api {
  @Get('health/live')
  live() { return { status: 'live' } }

  @Get('health/ready')
  async ready() {
    await checkDatabase()
    return { status: 'ready' }
  }

  @Post('auth/login')
  login(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    return login(parse(loginInput, request.body), reply)
  }

  @Post('auth/mfa/verify')
  verify(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    return finishLogin(request, reply, parse(code, request.body).code)
  }

  @Post('auth/logout')
  logout(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    return logout(request, reply)
  }

  @Get('auth/me')
  async me(@Req() request: FastifyRequest) {
    const session = await lookupSession(request)
    return { account: session ? toAccount(session) : null }
  }

  @Patch('auth/profile')
  async profile(@Req() request: FastifyRequest) {
    const value = parse(z.strictObject({ displayName }), request.body)
    return changeProfile(await requireSession(request), value.displayName)
  }

  @Post('auth/password/change')
  async password(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const value = parse(change, request.body)
    return changePassword(await requireSession(request, true), value.current, value.password, reply)
  }

  @Post('auth/mfa/setup')
  async setup(@Req() request: FastifyRequest) {
    return setupMfa(await requireSession(request))
  }

  @Post('auth/mfa/confirm')
  async confirm(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    return confirmMfa(await requireSession(request), parse(code, request.body).code, reply)
  }

  @Post('auth/mfa/disable')
  async disableMfa(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const value = parse(code.extend({ current: loginInput.shape.password }), request.body)
    return disableMfa(await requireSession(request), value.current, value.code, reply)
  }

  @Get('auth/api-keys')
  async apiKeys(@Req() request: FastifyRequest) {
    const user = await requireSession(request)
    return listApiKeys(user.id, user.policy_version)
  }

  @Post('auth/api-keys')
  async newApiKey(@Req() request: FastifyRequest) {
    const user = await requireSession(request)
    const { name } = parse(z.strictObject({ name: z.string().trim().min(1).max(80).regex(/^[^\u0000-\u001f\u007f]+$/u) }), request.body)
    return createApiKey(user, name)
  }

  @Delete('auth/api-keys/:id')
  async removeApiKey(@Req() request: FastifyRequest) {
    const user = await requireSession(request)
    return revokeApiKey(user.id, id(request))
  }

  @Post('service/meetings')
  async serviceMeeting(@Req() request: FastifyRequest) {
    const input = parse(meetingInput.omit({ inviteeIds: true, cohostIds: true }), request.body)
    const meeting = await createApiMeeting(request, { ...input, inviteeIds: [], cohostIds: [] })
    return { id: meeting.id, status: meeting.status, version: meeting.version,
      link: new URL(`/m/${meeting.slug}`, origin).href }
  }

  @Get('auth/sessions')
  async sessions(@Req() request: FastifyRequest) {
    return { sessions: await listSessions(await requireSession(request)) }
  }

  @Delete('auth/sessions/:id')
  async revoke(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    return revokeSession(await requireSession(request), id(request), reply)
  }

  @Get('admin/users')
  async accounts(@Req() request: FastifyRequest) {
    await requireAdmin(request)
    const search = parse(z.string().trim().max(254).optional(), (request.query as Record<string, unknown>).q)
    return managedAccounts(after(request), search ?? '')
  }

  @Post('admin/users')
  async provision(@Req() request: FastifyRequest) {
    const actor = await requireAdmin(request)
    return createAccount(parse(userInput, request.body), actor)
  }

  @Post('admin/users/:id/:action')
  async accountAction(@Req() request: FastifyRequest) {
    const actor = await requireAdmin(request)
    const target = id(request)
    switch (path(request, 'action')) {
      case 'disable': return setAccountStatus(actor, target, 'disabled')
      case 'enable': return setAccountStatus(actor, target, 'active')
      case 'reset-password': return resetAccountPassword(actor, target, parse(reset, request.body).password)
      case 'meeting-creation': {
        const { enabled } = parse(z.strictObject({ enabled: z.boolean() }), request.body)
        return setCreationPermission(actor, target, enabled)
      }
      default: throw new NotFoundException()
    }
  }

  @Get('admin/settings')
  async workspacePolicy(@Req() request: FastifyRequest) {
    await requireAdmin(request)
    return getWorkspacePolicy()
  }

  @Patch('admin/settings')
  async workspacePolicyUpdate(@Req() request: FastifyRequest) {
    const actor = await requireAdmin(request)
    return updateWorkspacePolicy(actor, parse(z.strictObject({ allowGuests: z.boolean(), version: z.number().int().positive() }), request.body))
  }

  @Get('admin/audit')
  async audit(@Req() request: FastifyRequest) {
    await requireAdmin(request)
    const { rows } = await db.query('SELECT id,action,actor_id AS "actorId", target_id AS "targetId",created_at AS "createdAt" FROM audit_events ORDER BY created_at DESC,id DESC LIMIT 50')
    return { events: rows }
  }

  @Get('admin/health')
  async health(@Req() request: FastifyRequest) {
    await requireAdmin(request)
    await checkDatabase()
    return { database: 'ready', conferencingAvailable: false }
  }

  @Get('directory/users')
  async directory(@Req() request: FastifyRequest) {
    const account = await requireSession(request)
    const search = parse(z.string().trim().min(2).max(80), (request.query as Record<string, unknown>).q)
    return findDirectory(search, account.id)
  }

  @Get('meetings')
  async meetings(@Req() request: FastifyRequest) {
    return listMeetings((await requireSession(request)).id, after(request))
  }

  @Post('meetings')
  async create(@Req() request: FastifyRequest) {
    return createMeeting((await requireSession(request)).id, parse(meetingInput, request.body))
  }

  @Get('meetings/:id')
  async meeting(@Req() request: FastifyRequest) {
    return (await meetingDetail((await requireSession(request)).id, id(request))).meeting
  }

  @Patch('meetings/:id')
  async edit(@Req() request: FastifyRequest) {
    const { version, ...input } = parse(update, request.body)
    return updateMeeting((await requireSession(request)).id, id(request), version, input)
  }

  @Post('meetings/:id/start')
  async start(@Req() request: FastifyRequest) {
    return startMeeting((await requireSession(request)).id, id(request))
  }

  @Post('meetings/:id/cancel')
  async cancel(@Req() request: FastifyRequest) {
    return changeMeeting((await requireSession(request)).id, id(request), 'cancel')
  }

  @Post('meetings/:id/rotate-link')
  async rotate(@Req() request: FastifyRequest) {
    return changeMeeting((await requireSession(request)).id, id(request), 'rotate-link')
  }

  @Get('meetings/:id/members')
  async meetingMembers(@Req() request: FastifyRequest) {
    return listMeetingMembers((await requireSession(request)).id, id(request))
  }

  @Get('meetings/:id/invitations')
  async invitations(@Req() request: FastifyRequest) {
    const { meeting } = await meetingDetail((await requireSession(request)).id, id(request))
    if (meeting.role === 'invitee') throw new NotFoundException()
    return { inviteeIds: meeting.inviteeIds, cohostIds: meeting.cohostIds }
  }

  @Post('meetings/:id/invitations')
  async invite(@Req() request: FastifyRequest) {
    return changeMember((await requireSession(request)).id, id(request), parse(invite, request.body).userId, 'invitee', false)
  }

  @Delete('meetings/:id/invitations/:userId')
  async uninvite(@Req() request: FastifyRequest) {
    return changeMember((await requireSession(request)).id, id(request), id(request, 'userId'), 'invitee', true)
  }

  @Put('meetings/:id/cohosts/:userId')
  async cohost(@Req() request: FastifyRequest) {
    return changeMember((await requireSession(request)).id, id(request), id(request, 'userId'), 'cohost', false)
  }

  @Delete('meetings/:id/cohosts/:userId')
  async removeCohost(@Req() request: FastifyRequest) {
    return changeMember((await requireSession(request)).id, id(request), id(request, 'userId'), 'cohost', true)
  }

  @Get('meetings/:id/calendar.ics')
  async calendar(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const { meeting } = await meetingDetail((await requireSession(request)).id, id(request))
    if (!meeting.startAt) throw new NotFoundException('This meeting has no schedule.')
    reply.type('text/calendar; charset=utf-8').header('Content-Disposition', 'attachment; filename="charmeet.ics"')
    return calendarFile(meeting, origin)
  }

  @Get('join/:slug')
  async join(@Req() request: FastifyRequest) {
    const session = await lookupSession(request)
    const user = session && !toAccount(session).nextStep ? session.id : null
    return joinContext(parse(slug, path(request, 'slug')), user)
  }
}

@Module({ controllers: [Api, McpRoutes] })
class App {}

async function checkDatabase() {
  const { rows } = await db.query<{ version: string }>('SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1')
  if (rows[0]?.version !== '005_api_keys.sql') throw new Error('Database schema does not match this build')
}

await checkDatabase()
const app = await NestFactory.create<NestFastifyApplication>(App, new FastifyAdapter({
  bodyLimit: 64 * 1024,
  requestTimeout: 10000,
  genReqId: () => crypto.randomUUID(),
}), { logger: ['error', 'warn'] })
await app.register(fastifyCookie)
const adapter = app.getHttpAdapter().getInstance()
const sensitive = (request: FastifyRequest) =>
  request.method === 'POST' && (request.url.split('?')[0] ?? '').startsWith('/api/v1/auth/')
adapter.addHook('onRequest', async (request, reply) => {
  reply.headers({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Request-ID': request.id })
  if (request.method === 'POST' && request.url.split('?')[0] === '/api/v1/service/meetings') {
    if (request.headers.origin && request.headers.origin !== origin) {
      return reply.code(403).send({ code: 'CSRF_REJECTED', message: 'This request must originate from CharMeet.', requestId: request.id })
    }
    return
  }
  if (request.method === 'POST' && mcpExternalPost.has(request.url.split('?')[0] ?? '')) {
    if (request.headers.origin && request.headers.origin !== origin) {
      return reply.code(403).send({ error: 'invalid_origin' })
    }
    return
  }
  if (request.url === '/mcp' && request.method === 'DELETE') return
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    if (request.headers.origin !== origin || request.headers['x-charmeet-csrf'] !== '1') {
      return reply.code(403).send({ code: 'CSRF_REJECTED', message: 'This request must originate from CharMeet.', requestId: request.id })
    }
  }
})
await app.register(fastifyRateLimit, {
  max: request => sensitive(request) ? 12 : 240, timeWindow: 60000, hook: 'onRequest',
  keyGenerator: request => {
    const address = request.headers['x-charmeet-client-ip']
    const ip = typeof address === 'string' ? address : request.ip
    return sensitive(request) ? `auth:${request.routeOptions.url}:${ip}` : `api:${ip}`
  },
})
function transportError(statusCode: unknown) {
  const status = typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500 ? statusCode : 500
  return {
    status,
    code: status === 429 ? 'RATE_LIMITED' : status >= 500 ? 'SERVER_ERROR' : 'INVALID_REQUEST',
    message: status === 429 ? 'Too many requests. Try again shortly.' : 'The request could not be completed.',
  }
}

app.useGlobalFilters({
  catch(error: unknown, host: import('@nestjs/common').ArgumentsHost) {
    const http = host.switchToHttp()
    const request = http.getRequest<FastifyRequest>()
    const reply = http.getResponse<FastifyReply>()
    const exception = error instanceof HttpException ? error : null
    const response = exception?.getResponse()
    if (!exception || !response || typeof response === 'string') {
      const statusCode = exception ? exception.getStatus()
        : error && typeof error === 'object' && 'statusCode' in error ? error.statusCode : undefined
      const { status, code, message } = transportError(statusCode)
      if (status >= 500) console.error(JSON.stringify({ requestId: request.id, event: 'api.error', status }))
      reply.code(status).send({ code, message, requestId: request.id })
      return
    }
    const status = exception.getStatus()
    const body = response as { code?: string; message?: string }
    if (status >= 500 && !body.code) console.error(JSON.stringify({ requestId: request.id, event: 'api.error', status }))
    reply.code(status).send({
      code: body.code ?? (status >= 500 ? 'SERVER_ERROR' : 'REQUEST_REJECTED'),
      message: status >= 500 && !body.code ? 'An unexpected error occurred.'
        : status === 404 && body.message?.startsWith('Cannot ') ? 'Not Found'
        : body.message ?? 'The request could not be completed.',
      requestId: request.id,
    })
  },
})
app.enableShutdownHooks()
adapter.addHook('onClose', async () => db.end())
await app.listen(Number(process.env.PORT ?? 3000), '0.0.0.0')
