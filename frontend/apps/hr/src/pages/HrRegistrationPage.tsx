import { registerHrRequest } from '@absensi/auth-ui/api'
import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { registrationSchema } from '@absensi/forms'
import { FieldError, PortalBrand, usePageTitle } from '@absensi/ui'

export default function HrRegistration({ onLogin }: { onLogin: () => void }) {
  const { register, handleSubmit, reset, formState: { errors, isSubmitting: pending } } = useForm({
    resolver: zodResolver(registrationSchema), defaultValues: { email: '', password: '', confirmPassword: '' }, mode: 'onTouched',
  })
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  usePageTitle('hr', success ? 'Pendaftaran berhasil' : 'Daftar akun HRD')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => { request.current?.abort() }, [])

  async function submit(values: { email: string; password: string; confirmPassword: string }) {
    if (request.current) return
    setError('')
    const controller = new AbortController()
    request.current = controller
    try {
      const response = await registerHrRequest(values, controller.signal)
      if (controller.signal.aborted) return
      if (response.status === 409) { setError('Email sudah terdaftar. Gunakan email lain atau masuk dengan akun yang ada.'); return }
      if (response.status === 400) { setError('Periksa email dan kata sandi 12–128 karakter serta konfirmasinya.'); return }
      if (response.status === 429) { setError('Terlalu banyak percobaan. Coba lagi nanti.'); return }
      if (!response.ok) throw new Error('Registration failed')
      reset()
      setSuccess(true)
    } catch {
      if (!controller.signal.aborted) setError('Pendaftaran belum dapat dipastikan. Coba masuk jika sudah mendaftar, atau coba lagi nanti.')
    } finally {
      if (request.current === controller) request.current = null
    }
  }

  return <main className="login-shell">
    <aside className="clock-panel" aria-hidden="true"><span className="clock-caption">Absensi WFH</span><div className="clock-stamp"><span>Waktu kerja</span><strong>08:00</strong><span>Ilustrasi cap waktu</span></div></aside>
    <section className="login-panel"><div className="login-content">
      <PortalBrand portal="hr" /><h1>Daftar akun HRD</h1>
      {success ? <>
        <p className="status-success" role="status">Akun HRD berhasil dibuat. Silakan masuk untuk mengelola karyawan.</p>
        <button type="button" onClick={onLogin}>Masuk HR</button>
      </> : <>
        <p>Buat akun untuk mengelola data dan akun karyawan.</p>
        <p>Versi demo: pendaftaran ini langsung memberi akses HRD tanpa verifikasi jabatan.</p>
        <form onSubmit={event => { void handleSubmit(submit)(event) }} noValidate aria-busy={pending} className="form-stack">
          <fieldset disabled={pending} className="form-stack">
          <div className="form-field"><label htmlFor="register-email">Email</label><input id="register-email" {...register('email')} type="email" autoComplete="username" maxLength={150} required aria-invalid={!!errors.email} aria-describedby={errors.email ? 'register-email-error' : undefined} />
          <FieldError id="register-email-error" message={errors.email?.message} /></div>
          <div className="form-field"><label htmlFor="register-password">Kata sandi</label><input id="register-password" {...register('password')} type="password" autoComplete="new-password" minLength={12} maxLength={128} aria-describedby={`password-help${errors.password ? ' register-password-error' : ''}`} aria-invalid={!!errors.password} required />
          <small className="field-help" id="password-help">Gunakan 12–128 karakter, bukan hanya spasi.</small>
          <FieldError id="register-password-error" message={errors.password?.message} /></div>
          <div className="form-field"><label htmlFor="confirm-password">Konfirmasi kata sandi</label><input id="confirm-password" {...register('confirmPassword')} type="password" autoComplete="new-password" minLength={12} maxLength={128} required aria-invalid={!!errors.confirmPassword} aria-describedby={errors.confirmPassword ? 'confirm-password-error' : undefined} />
          <FieldError id="confirm-password-error" message={errors.confirmPassword?.message} /></div>
          {error && <p className="login-error" role="alert">{error}</p>}
          <button disabled={pending}>{pending ? 'Sedang mendaftar…' : 'Daftar HRD'}</button>
          </fieldset>
        </form>
        <p><button className="button-link" type="button" onClick={onLogin}>Kembali ke masuk HR</button></p>
      </>}
    </div></section>
  </main>
}
