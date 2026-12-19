const API_PREFIX = '/api'
const DEFAULT_TIMEOUT_MS = 10_000

export function request(path: string, { token, timeoutMs = DEFAULT_TIMEOUT_MS, ...init }: RequestInit & { token?: string; timeoutMs?: number } = {}) {
  const headers = new Headers(init.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const timeout = AbortSignal.timeout(timeoutMs)
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout
  return fetch(`${API_PREFIX}${path}`, { ...init, headers, signal })
}

export function jsonBody(value: unknown) {
  return { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) }
}
