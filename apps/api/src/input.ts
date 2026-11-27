import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common'
import type { FastifyRequest } from 'fastify'
import type { z } from 'zod'

export const origin = new URL(process.env.CHARMEET_ORIGIN ?? 'http://localhost:8787').origin
if (!origin.startsWith('https://') && !new Set(['localhost', '127.0.0.1', '[::1]']).has(new URL(origin).hostname)) {
  throw new Error('CHARMEET_ORIGIN must use HTTPS outside localhost')
}
export const secure = origin.startsWith('https://')

export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value)
  if (!parsed.success) throw new BadRequestException({ code: 'INVALID_INPUT', message: parsed.error.issues[0]?.message ?? 'Invalid input' })
  return parsed.data
}

export const denied = () => new ForbiddenException({ code: 'POLICY_DENIED', message: 'You do not have permission for this action.' })
export const signIn = () => new UnauthorizedException({ code: 'AUTHENTICATION_REQUIRED', message: 'Sign in to continue.' })
export const isUniqueConflict = (error: unknown) => typeof error === 'object' && error !== null && 'code' in error && error.code === '23505'
export const cookieName = (name: string) => secure ? `__Host-cm-${name}` : `cm-${name}`
export const cookieOptions = { httpOnly: true, secure, sameSite: 'lax' as const, path: '/' }
export const cookie = (request: FastifyRequest, name: string) => request.cookies[cookieName(name)]
