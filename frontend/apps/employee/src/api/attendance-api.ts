import { request, jsonBody } from '@absensi/api'
import type { EmployeeProfileInput } from '@absensi/forms'

export const createOwnProfile = (token: string, values: EmployeeProfileInput, signal: AbortSignal) =>
  request('/me/employee-profile', { method: 'POST', token, signal, ...jsonBody({ ...values, phoneNumber: values.phoneNumber || null }) })

export function submitAttendance(token: string, photo: File, signal: AbortSignal) {
  const body = new FormData()
  body.append('photo', photo)
  return request('/attendances', { method: 'POST', token, signal, body, timeoutMs: 15_000 })
}
