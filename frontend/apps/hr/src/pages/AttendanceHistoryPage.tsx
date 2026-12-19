import { useAttendanceHistory } from '../hooks/useAttendanceHistory'
import { usePageTitle } from '@absensi/ui'
import '../hr.css'
import { formatJoinDate, formatCheckIn } from '../utils/dates'

export default function HrDashboard({ token, onExpired }: {
  token: string; onExpired: () => void
}) {
  const { page, employees, namesFailed, cursor, history, loading, error, photoId, photoUrl, photoError, beginPageLoad, selectPhoto, setNamesFailed, setRevision, setCursor, setHistory } = useAttendanceHistory(token, onExpired)
  usePageTitle('hr', photoId === null ? 'Riwayat Absensi' : 'Foto Bukti WFH')
  return <section className="hr-content" aria-labelledby="attendance-title">
    <h2 id="attendance-title">Riwayat absensi</h2>
    <p>Lihat waktu check-in dan foto bukti karyawan. Riwayat absensi hanya dapat dibaca.</p>
    <button type="button" className="button-secondary" disabled={loading} onClick={() => { beginPageLoad(); setNamesFailed(false); setRevision(value => value + 1) }}>Muat ulang</button>
    {namesFailed && <p role="status">Nama karyawan belum bisa dimuat. ID karyawan tetap ditampilkan.</p>}
    {loading ? <p role="status">Memuat riwayat…</p> : error ? <p className="hr-error" role="alert">{error}</p> : <>
      {page.items.length === 0 ? <p>Belum ada catatan absensi pada halaman ini.</p> : <div className="hr-table-scroll" role="region" aria-label="Tabel riwayat absensi" tabIndex={0}><table>
        <caption>Check-in WFH · waktu Asia/Jakarta</caption>
        <thead><tr><th scope="col">Karyawan</th><th scope="col">Tanggal WFH</th><th scope="col">Waktu check-in</th><th scope="col">Bukti</th></tr></thead>
        <tbody>{page.items.map(row => <tr key={row.id}>
          <td>{employees[row.employeeId]?.fullName ?? `Karyawan #${row.employeeId}`}<small>{employees[row.employeeId]?.nip ?? `ID ${row.employeeId}`}</small></td>
          <td>{formatJoinDate(row.attendanceDate)}</td>
          <td>{formatCheckIn(row.submittedAt)}</td>
          <td><button type="button" className="button-secondary" onClick={() => selectPhoto(row.id)} aria-label={`Buka foto absensi ${row.id}`}>Buka foto</button></td>
        </tr>)}</tbody>
      </table></div>}
      <nav className="hr-pagination" aria-label="Halaman riwayat">
        <button type="button" className="button-secondary" disabled={!history.length} onClick={() => { beginPageLoad(); selectPhoto(null); setCursor(history[history.length - 1]); setHistory(items => items.slice(0, -1)) }}>Sebelumnya</button>
        <button type="button" className="button-secondary" disabled={page.nextCursor === null} onClick={() => { beginPageLoad(); selectPhoto(null); setHistory(items => [...items, cursor]); setCursor(page.nextCursor ?? undefined) }}>Berikutnya</button>
      </nav>
    </>}
    {photoId !== null && <section className="hr-photo" aria-label={`Foto bukti absensi ${photoId}`}>
      <header><h2>Foto bukti #{photoId}</h2><button type="button" className="button-secondary" onClick={() => selectPhoto(null)}>Tutup foto</button></header>
      {photoError ? <p className="hr-error" role="alert">{photoError}</p> : photoUrl ? <img src={photoUrl} alt={`Bukti absensi nomor ${photoId}`} /> : <p role="status">Memuat foto…</p>}
    </section>}
  </section>
}
