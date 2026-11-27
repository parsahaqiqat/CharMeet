import { useCallback, useEffect, useState } from 'react'

export class ApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly code: string) { super(message) }
}

export async function api<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    method,
    credentials: 'same-origin',
    headers: { 'X-CharMeet-CSRF': '1', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  })
  const value = await response.json()
  if (!response.ok) throw new ApiError(value.message ?? 'The request could not be completed.', response.status, value.code ?? '')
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
