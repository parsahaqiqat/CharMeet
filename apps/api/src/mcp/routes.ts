import { BadRequestException, Controller, Delete, Get, Post, Req, Res, All } from '@nestjs/common'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { uuid } from '../../../../packages/contracts/meetings'
import { requireSession } from '../auth'
import { origin, parse } from '../input'
import {
  authorizationMetadata, authorizationRequest, completeConsent, consentOptions, exchangeToken,
  listConnections, OAuthError, registerClient, resourceMetadata, revokeConnection,
} from './oauth'
import { handleMcp } from './tools'

export const mcpExternalPost = new Set(['/mcp', '/oauth/token', '/oauth/register'])

async function oauthResponse(reply: FastifyReply, status: number, fn: () => Promise<unknown>) {
  try {
    return reply.code(status).send(await fn())
  } catch (error) {
    if (!(error instanceof OAuthError)) throw error
    return reply.code(400).send({ error: error.code })
  }
}

async function portalConsent<T>(operation: () => Promise<T>) {
  try {
    return await operation()
  } catch (error) {
    if (!(error instanceof OAuthError)) throw error
    throw new BadRequestException({ code: 'MCP_CONSENT_INVALID', message: 'The connection request is invalid or its permissions are no longer available.' })
  }
}

@Controller()
export class McpRoutes {
  @Get(['.well-known/oauth-protected-resource/mcp', '.well-known/oauth-protected-resource'])
  protectedResource() { return resourceMetadata() }

  @Get('.well-known/oauth-authorization-server')
  authorizationServer() { return authorizationMetadata() }

  @Get('oauth/authorize')
  async authorize(@Req() request: FastifyRequest, @Res() reply: FastifyReply) {
    try {
      const { params } = await authorizationRequest(request.query)
      const consent = new URL('/connect/mcp', origin)
      for (const [key, value] of Object.entries(params)) if (value !== undefined) consent.searchParams.set(key, value)
      return reply.redirect(consent.href, 303)
    } catch (error) {
      if (!(error instanceof OAuthError)) throw error
      return reply.code(400).send({ error: error.code })
    }
  }

  @Post('oauth/register')
  register(@Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    return oauthResponse(reply, 201, () => registerClient(req.body))
  }

  @Post('oauth/token')
  token(@Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/x-www-form-urlencoded') {
      return reply.code(400).send({ error: 'invalid_request' })
    }
    return oauthResponse(reply, 200, () => exchangeToken(req.body))
  }

  @Get('api/v1/mcp/consent')
  async getConsent(@Req() req: FastifyRequest) {
    const user = await requireSession(req)
    return portalConsent(() => consentOptions(req.query, user))
  }

  @Post('api/v1/mcp/consent')
  async consent(@Req() req: FastifyRequest) {
    const user = await requireSession(req)
    const { params, scopes, approve } = parse(z.strictObject({ params: z.record(z.string(), z.string()),
      scopes: z.array(z.string()).max(30), approve: z.boolean() }), req.body)
    return portalConsent(async () => ({ redirect: await completeConsent(params, user, scopes, approve) }))
  }

  @Get('api/v1/mcp/connections')
  async connections(@Req() req: FastifyRequest) {
    return listConnections(await requireSession(req))
  }

  @Delete('api/v1/mcp/connections/:id')
  async revoke(@Req() req: FastifyRequest) {
    const user = await requireSession(req)
    return revokeConnection(user.id, parse(uuid, (req.params as { id: string }).id))
  }

  @All('mcp')
  transport(@Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    return handleMcp(req, reply)
  }
}
