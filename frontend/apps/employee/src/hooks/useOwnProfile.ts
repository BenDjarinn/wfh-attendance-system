import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { employeeProfileSchema, type EmployeeProfileInput } from '@absensi/forms'
import { createOwnProfile } from '../api/attendance-api'

const schema = employeeProfileSchema()
export function useOwnProfile(token: string, onExpired: () => void, onComplete: () => void) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema), mode: 'onTouched',
    defaultValues: { fullName: '', department: '', jobTitle: '', phoneNumber: '', joinDate: '' },
  })
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const [error, setError] = useState('')
  async function submit(values: EmployeeProfileInput) {
    if (controller.current) return
    const active = new AbortController()
    controller.current = active
    setError('')
    try {
      const response = await createOwnProfile(token, values, active.signal)
      if (active.signal.aborted) return
      if (response.status === 401) { onExpired(); return }
      if (response.status === 409) { setError('NIP atau profil sudah terdaftar. Periksa NIP; jika profil sudah dibuat, keluar lalu masuk kembali.'); return }
      if (!response.ok) throw new Error()
      onComplete()
    } catch { if (!active.signal.aborted) setError('Profil belum bisa disimpan. Periksa data lalu coba lagi.') }
    finally { if (controller.current === active) controller.current = null }
  }
  return { register, handleSubmit, errors, isSubmitting, error, submit }
}
