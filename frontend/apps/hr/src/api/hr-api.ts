import { jsonBody, request } from '@absensi/api'
import type { Employee } from '../types/employee'
import type { EmployeeFields } from '../schemas/employee.schema'

export const getDepartments = (token: string, signal: AbortSignal) => request('/departments', { token, signal })
export const getEmployees = (token: string, before: number | null | undefined, signal: AbortSignal) => request(`/employees${before == null ? '' : `?before=${before}`}`, { token, signal })
export const getAttendances = (token: string, before: number | undefined, signal: AbortSignal) => request(`/attendances${before === undefined ? '' : `?before=${before}`}`, { token, signal })
export const getPhoto = (token: string, id: number, signal: AbortSignal) => request(`/attendances/${id}/photo`, { token, signal })

export function saveEmployee(token: string, employee: Employee | null, fields: EmployeeFields, signal: AbortSignal) {
  const profile = { fullName: fields.fullName, jobTitle: fields.jobTitle, joinDate: fields.joinDate }
  const body = employee ? {
    ...profile,
    ...(fields.email.toLowerCase() !== employee.user.email.toLowerCase() ? { email: fields.email } : {}),
    ...(fields.department !== employee.department ? { department: fields.department } : {}),
    phoneNumber: fields.phoneNumber || null, active: fields.active === 'true',
  } : {
    ...profile, department: fields.department, email: fields.email, password: fields.password,
    ...(fields.phoneNumber ? { phoneNumber: fields.phoneNumber } : {}),
  }
  return request(employee ? `/employees/${employee.id}` : '/employees', { method: employee ? 'PATCH' : 'POST', token, signal, ...jsonBody(body) })
}
