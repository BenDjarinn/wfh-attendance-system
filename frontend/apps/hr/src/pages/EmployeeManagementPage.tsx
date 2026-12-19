import { getEmployees } from '../api/hr-api'
import { useEffect, useRef, useState } from 'react'
import { usePageTitle } from '@absensi/ui'
import EmployeeForm from '../components/EmployeeForm'
import type { Employee } from '../types/employee'
import { formatJoinDate } from '../utils/dates'

type Page = { items: Employee[]; nextCursor: number | null }

export default function EmployeeManagement({ token, onExpired }: { token: string; onExpired: () => void }) {
  const [cursors, setCursors] = useState<(number | null)[]>([null])
  const [page, setPage] = useState<Page | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)
  const [editing, setEditing] = useState<Employee | null | undefined>(undefined)
  usePageTitle('hr', editing === undefined ? 'Manajemen Karyawan' : editing ? 'Ubah Karyawan' : 'Tambah Karyawan')
  const opener = useRef<HTMLButtonElement | null>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const cursor = cursors[cursors.length - 1]

  useEffect(() => {
    const controller = new AbortController()
    const timeout = AbortSignal.timeout(10000)
    void (async () => {
      const response = await getEmployees(token, cursor, AbortSignal.any([controller.signal, timeout]))
      if (controller.signal.aborted) return
      if (response.status === 401) { onExpired(); return }
      if (response.status === 403) { setError('Anda tidak memiliki izin untuk melihat daftar karyawan.'); return }
      if (!response.ok) throw new Error()
      const result = await response.json() as Page
      if (!controller.signal.aborted) setPage(result)
    })().catch(() => {
      if (!controller.signal.aborted) setError(timeout.aborted
        ? 'Waktu tunggu habis. Muat ulang daftar untuk mencoba lagi.'
        : 'Daftar karyawan belum bisa dimuat. Coba muat ulang.')
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [token, cursor, revision, onExpired])

  function load(next: (number | null)[]) {
    setCursors(next)
    setPage(null)
    setLoading(true)
    setError('')
    setRevision(value => value + 1)
  }

  function open(employee: Employee | null, button: HTMLButtonElement) {
    opener.current = button
    setNotice('')
    setEditing(employee)
  }

  return <section className="hr-content" aria-labelledby="employees-title">
    <div className="hr-section-header">
      <div><h2 id="employees-title">Daftar karyawan</h2><p>Kelola data karyawan dan akses akun kerja.</p></div>
      {editing === undefined && <button ref={addButton} type="button" onClick={event => open(null, event.currentTarget)}>Tambah karyawan</button>}
    </div>
    <div role="status">{notice}</div>
    {editing !== undefined ? <EmployeeForm key={editing?.id ?? 'new'} employee={editing} token={token} onExpired={onExpired}
      onCancel={() => { setEditing(undefined); requestAnimationFrame(() => (opener.current?.isConnected ? opener.current : addButton.current)?.focus()) }}
      onSaved={() => {
        setNotice(editing ? 'Perubahan data karyawan tersimpan.' : 'Karyawan dan akun kerja berhasil dibuat.')
        setEditing(undefined)
        requestAnimationFrame(() => addButton.current?.focus())
        load(editing ? cursors : [null])
      }} /> : null}
    <div hidden={editing !== undefined}>
      <div className="hr-actions"><button type="button" className="button-secondary" disabled={loading} onClick={() => load(cursors)}>Muat ulang</button></div>
      {loading ? <p role="status">Memuat daftar karyawan…</p> : error ? <p role="alert" className="hr-error">{error}</p> : page && (
        page.items.length ? <div className="hr-table-scroll" role="region" aria-label="Tabel karyawan" tabIndex={0}><table>
          <caption>Karyawan · halaman {cursors.length}</caption>
          <thead><tr><th scope="col">Nama dan NIP</th><th scope="col">Departemen dan jabatan</th><th scope="col">Kontak</th><th scope="col">Mulai kerja</th><th scope="col">Status Karyawan</th><th scope="col">Tindakan</th></tr></thead>
          <tbody>{page.items.map(employee => <tr key={employee.id}>
            <th scope="row">{employee.fullName}<small>NIP {employee.nip}</small></th>
            <td>{employee.department}<small>{employee.jobTitle}</small></td>
            <td>{employee.user.email}<small>{employee.phoneNumber ?? 'Tanpa nomor telepon'}</small></td>
            <td>{formatJoinDate(employee.joinDate)}</td>
            <td><span className="status-badge" data-active={employee.user.active}>{employee.user.active ? 'Aktif' : 'Nonaktif'}</span></td>
            <td><button type="button" className="button-secondary hr-edit-button" aria-label={`Ubah data ${employee.fullName}, NIP ${employee.nip}`} onClick={event => open(employee, event.currentTarget)}>Ubah</button></td>
          </tr>)}</tbody>
        </table></div> : <p>{cursor === null ? 'Belum ada karyawan. Pilih Tambah karyawan untuk membuat akun pertama.' : 'Tidak ada karyawan pada halaman ini.'}</p>
      )}
      <nav className="hr-pagination" aria-label="Halaman daftar karyawan">
        <button type="button" className="button-secondary" disabled={loading || cursor === null} onClick={() => load(cursors.slice(0, -1))}>Sebelumnya</button>
        <button type="button" className="button-secondary" disabled={loading || page?.nextCursor == null} onClick={() => {
          if (page?.nextCursor != null) load([...cursors, page.nextCursor])
        }}>Berikutnya</button>
      </nav>
    </div>
  </section>
}
