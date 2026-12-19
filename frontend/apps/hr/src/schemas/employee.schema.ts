import { z } from 'zod'
import { emailSchema, newPasswordSchema, employeeProfileSchema } from '@absensi/forms'

export const employeeFieldNames = ['fullName', 'department', 'jobTitle', 'phoneNumber', 'joinDate', 'email', 'password', 'active'] as const
export type EmployeeField = typeof employeeFieldNames[number]
export type EmployeeFields = Record<EmployeeField, string>
export function employeeSchema(departments: string[], creating: boolean, storedDepartment?: string) {
  return employeeProfileSchema(departments).extend({
    department: z.string().trim().refine(value => departments.includes(value) || (!creating && !!storedDepartment && value === storedDepartment), 'Pilih departemen dari daftar yang tersedia.'),
    email: emailSchema,
    password: creating ? newPasswordSchema : z.string(),
    active: creating ? z.string() : z.string().refine(value => ['true', 'false'].includes(value), 'Pilih status Aktif atau Nonaktif.'),
  })
}
