import { z } from 'zod'

export const emailSchema = z.string().trim().max(150, 'Email maksimal 150 karakter.')
  .pipe(z.email({ error: 'Isi alamat email yang valid. Contoh: nama@example.com.' }))
export const newPasswordSchema = z.string()
  .refine(value => Array.from(value).length >= 12 && Array.from(value).length <= 128 && !!value.trim(), 'Kata sandi harus 12–128 karakter dan bukan hanya spasi.')
// Login must continue accepting existing passwords, including older short passwords.
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Isi kata sandi.').max(128, 'Kata sandi maksimal 128 karakter.'),
})
export const registrationSchema = z.object({
  email: emailSchema, password: newPasswordSchema,
  confirmPassword: z.string().min(1, 'Ulangi kata sandi.'),
}).refine(values => values.password === values.confirmPassword, {
  path: ['confirmPassword'], error: 'Konfirmasi kata sandi tidak cocok.',
})

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024
export const PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const photoSchema = z.file({ error: 'Pilih foto bukti terlebih dahulu.' })
  .min(1, 'Foto tidak boleh kosong.')
  .max(MAX_PHOTO_BYTES, 'Ukuran foto maksimal 5 MiB.')
  .mime([...PHOTO_MIME_TYPES], 'Pilih foto JPEG, PNG, atau WebP.')
export const attendanceSchema = z.object({
  photo: z.custom<FileList>(value => typeof FileList !== 'undefined' && value instanceof FileList, 'Pilih foto bukti terlebih dahulu.')
    .transform(files => files.item(0)).pipe(photoSchema),
})

export const EMPLOYEE_DEPARTMENTS = ['HR', 'IT', 'Finance', 'Operations', 'Sales', 'Marketing', 'QA'] as const
export function employeeProfileSchema(departments: readonly string[] = EMPLOYEE_DEPARTMENTS) {
  return z.object({
    fullName: z.string().trim().refine(value => /^[\p{L}][\p{L}\p{M} .'’-]*$/u.test(value) && Array.from(value).length <= 150, 'Isi nama 1–150 karakter, diawali huruf. Gunakan huruf, spasi, titik, apostrof, atau tanda hubung.'),
    department: z.string().trim().refine(value => departments.includes(value), 'Pilih departemen dari daftar yang tersedia.'),
    jobTitle: z.string().trim().refine(value => !!value && Array.from(value).length <= 100 && !Array.from(value).some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127), 'Isi jabatan 1–100 karakter, bukan hanya spasi atau karakter kontrol.'),
    phoneNumber: z.string().trim().refine(value => !value || /^\+?[0-9]{8,15}$/.test(value), 'Isi 8–15 digit, boleh diawali +. Contoh: 081234567890 atau +6281234567890.'),
    joinDate: z.string().refine(value => {
      const date = new Date(`${value}T00:00:00.000Z`)
      return /^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
    }, 'Pilih tanggal mulai kerja yang valid dengan tahun 0001–9999.'),
  })
}
export type EmployeeProfileInput = z.infer<ReturnType<typeof employeeProfileSchema>>
