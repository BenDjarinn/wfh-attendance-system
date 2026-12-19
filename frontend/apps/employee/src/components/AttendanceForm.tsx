import { PHOTO_MIME_TYPES } from '@absensi/forms'
import type { AttendanceStatus } from '@absensi/auth-ui'
import { FieldError, usePageTitle } from '@absensi/ui'
import PhotoGuide from './PhotoGuide'
import { useAttendanceForm } from '../hooks/useAttendanceForm'

export default function AttendanceForm({ token, attendanceStatus, onRecorded, onExpired }: { token: string; attendanceStatus?: AttendanceStatus; onRecorded: (status: AttendanceStatus) => void; onExpired: () => void }) {
  const { register, handleSubmit, errors, pending, done, message, failed, setMessage, submit } = useAttendanceForm(token, onExpired, attendanceStatus, onRecorded)
  usePageTitle('employee', done ? 'Absensi Tercatat' : 'Absensi Karyawan')
  return <div className="attendance-layout">
    <section className="attendance-panel" aria-labelledby="upload-title">
      <h2 id="upload-title">Catat WFH hari ini</h2>
      <p>Satu absensi setiap hari. Waktu dicatat otomatis saat pengiriman berhasil.</p>
      <form onSubmit={event => { void handleSubmit(submit)(event) }} noValidate aria-busy={pending} className="form-stack">
        <fieldset disabled={pending || done} className="form-stack">
          <div className="form-field"><label htmlFor="photo">Foto bukti</label>
          <small className="field-help" id="photo-help">JPEG, PNG, atau WebP, maksimal 5 MiB.</small>
          <input id="photo" {...register('photo', { onChange: () => setMessage('') })} type="file" accept={PHOTO_MIME_TYPES.join(',')} aria-invalid={!!errors.photo} aria-describedby={`photo-help${errors.photo ? 'photo-error' : ''}`} required />
          <FieldError id="photo-error" message={errors.photo?.message} /></div>
          <button disabled={pending || done}>{pending ? 'Sedang mengirim…' : done ? 'Absensi tercatat' : 'Absen hari ini'}</button>
        </fieldset>
        {message && <p className={failed ? 'login-error' : 'status-success'} role={failed ? 'alert' : 'status'}>{message}</p>}
      </form>
    </section>
    <PhotoGuide />
  </div>
}
