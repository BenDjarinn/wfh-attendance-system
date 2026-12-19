import { getDepartments, saveEmployee } from '../api/hr-api'
import { useEffect, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { employeeSchema, type EmployeeFields } from '../schemas/employee.schema'
import type { Employee } from '../types/employee'

export function useEmployeeForm({ employee, token, onExpired, onSaved }: {
 employee: Employee | null; token: string; onExpired: () => void; onSaved: () => void
}) {
  const request = useRef<AbortController | null>(null)
  const [error, setError] = useState('')
  const [departments, setDepartments] = useState<string[] | null>(null)
  const [departmentError, setDepartmentError] = useState('')
  const [departmentRevision, setDepartmentRevision] = useState(0)
  const { register, handleSubmit, reset, control, formState: { errors: fieldErrors, isSubmitting: saving } } = useForm({
    resolver: zodResolver(employeeSchema(departments ?? [], !employee, employee?.department)),
    mode: 'onTouched',
    defaultValues: {
      fullName: employee?.fullName ?? '', department: employee?.department ?? '',
      jobTitle: employee?.jobTitle ?? '', phoneNumber: employee?.phoneNumber ?? '', joinDate: employee?.joinDate.slice(0, 10) ?? '',
      email: employee?.user.email ?? '', password: '', active: String(employee?.user.active ?? true),
    },
  })
  // Keep the selection stable when the async catalog replaces the stored-value option.
  const selectedDepartment = useWatch({ control, name: 'department' })

  useEffect(() => {
    return () => request.current?.abort()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void (async () => {
      const response = await getDepartments(token, controller.signal)
      if (controller.signal.aborted) return
      if (response.status === 401) { onExpired(); return }
      if (!response.ok) throw new Error('Department list unavailable')
      const result: unknown = await response.json()
      if (controller.signal.aborted) return
      if (!result || typeof result !== 'object' || !('items' in result) || !Array.isArray(result.items) || !result.items.length || !result.items.every(item => typeof item === 'string' && item.trim())) throw new Error('Invalid department list')
      setDepartments(result.items)
    })().catch(() => {
      if (!controller.signal.aborted) setDepartmentError('Daftar departemen belum dapat dimuat. Coba muat ulang.')
    })
    return () => controller.abort()
  }, [token, onExpired, departmentRevision])

  async function save(fields: EmployeeFields) {
    if (request.current) return
    setError('')
    if (!departments) { setError('Tunggu daftar departemen tersedia sebelum menyimpan.'); return }
    const controller = new AbortController()
    request.current = controller
    const timeout = AbortSignal.timeout(10000)
    setError('')
    try {
      const response = await saveEmployee(token, employee, fields, AbortSignal.any([controller.signal, timeout]))
      if (controller.signal.aborted) return
      if (response.status === 401) { onExpired(); return }
      if (response.ok) { reset(); onSaved(); return }
      if (response.status === 409) setError('Email atau NIP sudah terdaftar.')
      else if (response.status === 400) {
        const result = await response.json() as { message?: unknown }
        if (controller.signal.aborted) return
        const messages = Array.isArray(result.message) ? result.message.filter((value): value is string => typeof value === 'string') : []
        setError(messages.length ? messages.join(' ') : 'Data tidak valid. Periksa isian dan coba lagi.')
      }
      else if (response.status === 403) setError('Anda tidak memiliki izin untuk menyimpan data karyawan.')
      else if (response.status === 404) setError('Karyawan tidak ditemukan. Tutup formulir dan muat ulang daftar.')
      else setError('Penyimpanan belum dapat dipastikan. Periksa daftar sebelum mencoba lagi.')
    } catch {
      if (!controller.signal.aborted) setError(timeout.aborted
        ? 'Waktu tunggu habis. Periksa daftar sebelum mencoba menyimpan lagi.'
        : 'Koneksi terputus. Periksa daftar sebelum mencoba menyimpan lagi.')
    } finally {
      request.current = null
    }
  }

  return { register, handleSubmit, fieldErrors, saving, error, departments, departmentError, selectedDepartment, save, reloadDepartments: () => { setDepartments(null); setDepartmentError(''); setDepartmentRevision(value => value + 1) } }
}
