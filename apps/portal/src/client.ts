import { useCallback, useEffect, useState } from 'react'
import { validationMessage } from './i18n'

export class ApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly code: string) { super(message) }
}

export async function api<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      credentials: 'same-origin',
      headers: { 'X-CharMeet-CSRF': '1', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new Error('CharMeet could not connect. Check your connection and try again.')
  }
  const unavailable = 'CharMeet is temporarily unavailable. Try again shortly.'
  const value: unknown = await response.json().catch(() => null)
  if (!value || typeof value !== 'object') {
    throw new ApiError(unavailable, response.status, 'INVALID_RESPONSE')
  }
  if (!response.ok) {
    const body = value as { message?: unknown; code?: unknown }
    const code = typeof body.code === 'string' ? body.code : ''
    const message = typeof body.message === 'string' ? body.message : 'The request could not be completed.'
    throw new ApiError(code === 'INVALID_INPUT' ? validationMessage(message) : message, response.status, code)
  }
  return value as T
}

export function useLoad<T>(path: string) {
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<{ path: string; data?: T; error?: string }>()
  const reload = useCallback(() => setRevision(value => value + 1), [])
  const replace = useCallback((data: T) => setState({ path, data }), [path])
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    api<T>(path, 'GET', undefined, controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ path, data })
    }, error => {
      if (!controller.signal.aborted) setState({ path, error: error.message })
    })
    return () => controller.abort()
  }, [path, revision])
  return { ...(state?.path === path ? state : undefined), reload, replace }
}

export async function allMeetings(signal: AbortSignal) {
  const meetings: import('../../../packages/contracts/meetings').Meeting[] = []
  let next: string | null = null
  do {
    const page: { meetings: typeof meetings; next: string | null } =
      await api(`/meetings${next ? `?after=${encodeURIComponent(next)}` : ''}`, 'GET', undefined, signal)
    meetings.push(...page.meetings)
    next = page.next
  } while (next)
  return meetings
}
