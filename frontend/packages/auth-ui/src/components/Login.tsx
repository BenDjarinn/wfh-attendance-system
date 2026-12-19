import { FieldError, PortalBrand, usePageTitle } from '@absensi/ui'
import type { Role, Session } from '../types'
import { useLogin } from '../hooks/useLogin'
import '../login.css'

export function Login({ expectedRole, title, error: sessionError, onLogin, onRegister }: {
  expectedRole: Role; title: string; error: string; onLogin: (session: Session) => void; onRegister?: () => void
}) {
  const { register, handleSubmit, errors, pending, error, wrongRole, login } = useLogin(expectedRole, onLogin)
  const portal = expectedRole === 'HR_ADMIN' ? 'hr' : 'employee'
  usePageTitle(portal, title)
  return <main className="login-shell">
    <aside className="clock-panel" aria-hidden="true"><span className="clock-caption">Absensi WFH</span><div className="clock-stamp"><span>Waktu kerja</span><strong>08:00</strong><span>Ilustrasi cap waktu</span></div></aside>
    <section className="login-panel"><div className="login-content">
      <PortalBrand portal={portal} /><h1>{title}</h1><p>Gunakan email dan kata sandi akun kerja kamu.</p>
      <form onSubmit={event => { void handleSubmit(login)(event) }} noValidate aria-busy={pending} className="form-stack">
        <fieldset disabled={pending} className="form-stack">
        <div className="form-field"><label htmlFor="email">Email kerja</label><input id="email" {...register('email')} type="email" autoComplete="username" maxLength={150} required aria-invalid={!!errors.email} aria-describedby={errors.email ? 'email-error' : undefined} />
        <FieldError id="email-error" message={errors.email?.message} /></div>
        <div className="form-field"><label htmlFor="password">Kata sandi</label><input id="password" {...register('password')} type="password" autoComplete="current-password" maxLength={128} required aria-invalid={!!errors.password} aria-describedby={errors.password ? 'password-error' : undefined} />
        <FieldError id="password-error" message={errors.password?.message} /></div>
        {(error || sessionError) && <p className="login-error" role="alert">{error || sessionError}</p>}
        {wrongRole && <p className="login-error" role="alert">Akun ini tidak sesuai untuk aplikasi ini. Gunakan akun {expectedRole === 'HR_ADMIN' ? 'HRD' : 'karyawan'}.</p>}
        <button disabled={pending}>{pending ? 'Sedang masuk…' : 'Masuk'}</button>
        </fieldset>
      </form>
      {onRegister && <p>Belum punya akun HRD? <button className="button-link" type="button" onClick={onRegister}>Daftar akun HRD</button></p>}
    </div></section>
  </main>
}
