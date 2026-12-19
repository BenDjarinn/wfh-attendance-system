import { EMPLOYEE_DEPARTMENTS } from '@absensi/forms'
import { FieldError, usePageTitle } from '@absensi/ui'
import { useOwnProfile } from '../hooks/useOwnProfile'

const fields = [
  ['fullName', 'Nama lengkap', 'text', 'Isi nama lengkap sesuai data karyawan.'],
  ['jobTitle', 'Jabatan', 'text', 'Maksimal 100 karakter.'],
  ['phoneNumber', 'Nomor telepon (opsional)', 'tel', '8–15 digit, boleh diawali +.'],
  ['joinDate', 'Tanggal mulai kerja', 'date', 'Pilih tanggal mulai bekerja.'],
] as const

export default function OwnProfileForm({ token, onExpired, onComplete }: { token: string; onExpired: () => void; onComplete: () => void }) {
  usePageTitle('employee', 'Lengkapi Profil Karyawan')
  const { register, handleSubmit, errors, isSubmitting, error, submit } = useOwnProfile(token, onExpired, onComplete)
  return <section className="attendance-panel" aria-labelledby="profile-title">
    <h2 id="profile-title">Lengkapi profil karyawan</h2>
    <p>NIP dibuat otomatis dengan format EMP + 9 digit angka setelah profil disimpan.</p>
    <p>Lengkapi profil dirimu sekali agar akun HRD ini juga bisa dipakai untuk absen. Email dan kata sandi tetap sama.</p>
    <form className="form-stack" noValidate onSubmit={event => { void handleSubmit(submit)(event) }} aria-busy={isSubmitting}>
      <fieldset className="form-stack" disabled={isSubmitting}>
        {fields.map(([name, label, type, help]) => <div className="form-field" key={name}>
          <label htmlFor={`own-${name}`}>{label}</label>
          <input id={`own-${name}`} type={type} {...register(name)} aria-invalid={!!errors[name]} aria-describedby={`own-${name}-help${errors[name] ? ` own-${name}-error` : ''}`} />
          <small className="field-help" id={`own-${name}-help`}>{help}</small>
          <FieldError id={`own-${name}-error`} message={errors[name]?.message} />
        </div>)}
        <div className="form-field"><label htmlFor="own-department">Departemen</label>
          <select id="own-department" {...register('department')} aria-invalid={!!errors.department} aria-describedby={errors.department ? 'own-department-error' : undefined}>
            <option value="">Pilih departemen</option>{EMPLOYEE_DEPARTMENTS.map(value => <option key={value}>{value}</option>)}
          </select><FieldError id="own-department-error" message={errors.department?.message} />
        </div>
        {error && <p className="login-error" role="alert">{error}</p>}
        <button disabled={isSubmitting}>{isSubmitting ? 'Sedang menyimpan…' : 'Simpan profil saya'}</button>
      </fieldset>
    </form>
  </section>
}
