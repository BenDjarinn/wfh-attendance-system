import { useEffect, useRef } from 'react'
import { FieldError } from '@absensi/ui'
import { useEmployeeForm } from '../hooks/useEmployeeForm'
import type { Employee } from '../types/employee'
import type { EmployeeField } from '../schemas/employee.schema'

export default function EmployeeForm(props: {
  employee: Employee | null; token: string; onExpired: () => void; onCancel: () => void; onSaved: () => void
}) {
  const { employee, onCancel } = props
  const { register, handleSubmit, fieldErrors, saving, error, departments, departmentError, selectedDepartment, save, reloadDepartments } = useEmployeeForm(props)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])
  function fieldProps(name: EmployeeField, help?: string) {
    return { ...register(name), id: `employee-${name}`, 'aria-invalid': !!fieldErrors[name], 'aria-describedby': [help, fieldErrors[name] && `employee-${name}-error`].filter(Boolean).join(' ') || undefined }
  }

  function fieldError(name: EmployeeField) {
    return <FieldError id={`employee-${name}-error`} message={fieldErrors[name]?.message} />
  }

  return <section className="hr-form-panel" aria-labelledby="employee-form-title">
    <h3 id="employee-form-title" ref={heading} tabIndex={-1}>{employee ? 'Ubah data karyawan' : 'Tambah karyawan'}</h3>
    {employee && <p>Menonaktifkan akun memblokir akses tanpa menghapus riwayat absensi.</p>}
    <form onSubmit={event => { void handleSubmit(save)(event) }} noValidate aria-busy={saving}>
      <fieldset disabled={saving}>
        <legend className="visually-hidden">Data karyawan</legend>
        <p>Isi data karyawan berikut. NIP dibuat otomatis; nomor telepon opsional.</p>
        <div className="hr-form-grid">
          <div className="hr-form-field">
            <label htmlFor="employee-nip">NIP</label>
            <input id="employee-nip" value={employee?.nip ?? 'Dibuat otomatis setelah disimpan'} readOnly aria-describedby="employee-nip-help" />
            <small id="employee-nip-help">{employee ? 'NIP tetap dan tidak dapat diubah, termasuk NIP lama.' : 'Format otomatis: EMP + 9 digit angka (12 karakter). Contoh: EMP000000001.'}</small>
          </div>
          <div className="hr-form-field"><label htmlFor="employee-fullName">Nama lengkap</label><input {...fieldProps('fullName', 'employee-name-help')} maxLength={150} required />
            <small id="employee-name-help">1–150 karakter. Huruf, spasi, titik, apostrof, atau tanda hubung.</small>{fieldError('fullName')}
          </div>
          <div className="hr-form-field"><label htmlFor="employee-department">Departemen</label><select {...fieldProps('department', 'employee-department-help')} value={selectedDepartment} disabled={!departments} required>
            <option value="">{departments ? 'Pilih departemen' : departmentError ? 'Departemen belum tersedia' : 'Memuat departemen…'}</option>
            {employee && !departments?.includes(employee.department) && <option value={employee.department}>{employee.department} (tersimpan)</option>}
            {departments?.map(department => <option key={department} value={department}>{department}</option>)}
          </select>
            <small id="employee-department-help">Pilih satu departemen dari daftar.</small>{fieldError('department')}
            {departmentError && <><small className="field-error" role="alert">{departmentError}</small><button type="button" className="button-secondary" onClick={reloadDepartments}>Muat ulang departemen</button></>}
          </div>
          <div className="hr-form-field"><label htmlFor="employee-jobTitle">Jabatan</label><input {...fieldProps('jobTitle', 'employee-job-help')} maxLength={100} required />
            <small id="employee-job-help">1–100 karakter, bukan hanya spasi.</small>{fieldError('jobTitle')}
          </div>
          <div className="hr-form-field"><label htmlFor="employee-phoneNumber">Nomor telepon (opsional)</label><input {...fieldProps('phoneNumber', 'employee-phone-help')} type="tel" maxLength={16} />
            <small id="employee-phone-help">8–15 digit, boleh diawali +. Contoh: 081234567890 atau +6281234567890.</small>{fieldError('phoneNumber')}
          </div>
          <div className="hr-form-field"><label htmlFor="employee-joinDate">Tanggal mulai kerja</label><input {...fieldProps('joinDate')} type="date" min="0001-01-01" max="9999-12-31" required />{fieldError('joinDate')}</div>
          <div className="hr-form-field"><label htmlFor="employee-email">Email kerja</label><input {...fieldProps('email', 'employee-email-help')} type="email" maxLength={150} required />
            <small id="employee-email-help">Email unik, maksimal 150 karakter. Contoh: nama@example.com.{employee && ' Email baru akan digunakan untuk login karyawan.'}</small>{fieldError('email')}
          </div>
          {employee ? <div className="hr-form-field"><label htmlFor="employee-active">Status Karyawan</label><select {...fieldProps('active')} required>
            <option value="true">Aktif</option><option value="false">Nonaktif</option>
          </select>{fieldError('active')}</div> : <>
            <div className="hr-form-field"><label htmlFor="employee-password">Kata sandi awal</label><input {...fieldProps('password', 'employee-password-help')} type="password" autoComplete="new-password" minLength={12} maxLength={128} required />
              <small id="employee-password-help">12–128 karakter, bukan hanya spasi.</small>{fieldError('password')}
            </div>
          </>}
        </div>
        <div className="hr-actions">
          <button type="submit" disabled={!departments}>{saving ? 'Menyimpan…' : 'Simpan'}</button>
          <button type="button" className="button-secondary" onClick={onCancel}>Batal</button>
        </div>
      </fieldset>
    </form>
    {error && <p className="hr-error" role="alert">{error}</p>}
  </section>
}
