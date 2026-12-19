import { jsonBody, request } from '@absensi/api'

export type Credentials = { email: string; password: string }
export const loginRequest = (values: Credentials & { portal: 'hr' | 'employee' }, signal: AbortSignal) => request('/login', { method: 'POST', signal, ...jsonBody(values) })
export const registerHrRequest = (values: Credentials & { confirmPassword: string }, signal: AbortSignal) => request('/hr/register', { method: 'POST', signal, ...jsonBody(values) })
