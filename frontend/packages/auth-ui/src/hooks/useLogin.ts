import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { loginSchema } from '@absensi/forms'
import { loginRequest } from '../api/auth-api'
import type { Role, Session } from '../types'
import { loginLimitMessage } from '../utils/login-error'

export function useLogin(expectedRole: Role, onLogin: (session: Session) => void) {
  const { register, handleSubmit, reset, formState: { errors, isSubmitting: pending } } = useForm({
    resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' }, mode: 'onTouched',
  })
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const [error, setError] = useState('')
  const [wrongRole, setWrongRole] = useState(false)
  async function login(values: { email: string; password: string }) {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setError(''); setWrongRole(false)
    try {
      const response = await loginRequest({ ...values, portal: expectedRole === 'HR_ADMIN' ? 'hr' : 'employee' }, controller.signal)
      if (controller.signal.aborted) return
      if (response.status === 401) { setError('Email atau kata sandi salah.'); return }
      if (response.status === 403) { setWrongRole(true); return }
      if (response.status === 429) {
        const detail: unknown = await response.json().catch(() => null)
        if (!controller.signal.aborted) setError(loginLimitMessage(detail))
        return
      }
      if (!response.ok) throw new Error('Login failed')
      const data = await response.json() as Partial<Session>
      if (controller.signal.aborted) return
      if ((data.role !== 'HR_ADMIN' && data.role !== 'EMPLOYEE') || typeof data.accessToken !== 'string' || !data.accessToken) throw new Error('Invalid session')
      if (data.role !== expectedRole) { setWrongRole(true); return }
      reset()
      onLogin({ role: data.role, accessToken: data.accessToken, ...(data.needsEmployeeProfile === true ? { needsEmployeeProfile: true } : {}) })
    } catch { if (!controller.signal.aborted) setError('Layanan masuk tidak tersedia. Coba lagi sebentar lagi.') }
    finally { if (request.current === controller) request.current = null }
  }
  return { register, handleSubmit, errors, pending, error, wrongRole, login }
}
