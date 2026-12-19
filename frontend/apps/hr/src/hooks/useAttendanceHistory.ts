import { getEmployees, getAttendances, getPhoto } from '../api/hr-api'
import { useEffect, useState } from 'react'
type Attendance = { id: number; employeeId: number; attendanceDate: string; submittedAt: string }
type Employee = { id: number; fullName: string; nip: string }
type Page<T> = { items: T[]; nextCursor: number | null }

export function useAttendanceHistory(token: string, onExpired: () => void) {
  const [page, setPage] = useState<Page<Attendance>>({ items: [], nextCursor: null })
  const [employees, setEmployees] = useState<Record<number, Employee>>({})
  const [namesFailed, setNamesFailed] = useState(false)
  const [cursor, setCursor] = useState<number | undefined>()
  const [history, setHistory] = useState<(number | undefined)[]>([])
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [photoId, setPhotoId] = useState<number | null>(null)
  const [photoUrl, setPhotoUrl] = useState('')
  const [photoError, setPhotoError] = useState('')

  function beginPageLoad() {
    setLoading(true)
    setError('')
  }

  function selectPhoto(id: number | null) {
    if (id === photoId) return
    setPhotoUrl('')
    setPhotoError('')
    setPhotoId(id)
  }

  useEffect(() => {
    const controller = new AbortController()
    void getAttendances(token, cursor, controller.signal).then(async response => {
      if (controller.signal.aborted) return
      if (response.status === 401) { onExpired(); return }
      if (!response.ok) throw new Error()
      const result = await response.json() as Page<Attendance>
      if (!controller.signal.aborted) setPage(result)
    }).catch(() => { if (!controller.signal.aborted) setError('Riwayat belum bisa dimuat. Coba lagi.') })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [token, cursor, revision, onExpired])

  useEffect(() => {
    const controller = new AbortController()
    void (async () => {
      const names: Record<number, Employee> = {}
      let before: number | null = null
      do {
        const response = await getEmployees(token, before, controller.signal)
        if (controller.signal.aborted) return
      if (response.status === 401) { onExpired(); return }
        if (!response.ok) throw new Error()
        const result = await response.json() as Page<Employee>
        for (const employee of result.items) names[employee.id] = employee
        if (result.nextCursor !== null && before !== null && result.nextCursor >= before) throw new Error()
        before = result.nextCursor
      } while (before !== null && !controller.signal.aborted)
      if (!controller.signal.aborted) {
        setEmployees(names)
        setNamesFailed(false)
      }
    })().catch(() => { if (!controller.signal.aborted) setNamesFailed(true) })
    return () => controller.abort()
  }, [token, revision, onExpired])

  useEffect(() => {
    if (photoId === null) return
    const controller = new AbortController()
    let url = ''
    void getPhoto(token, photoId, controller.signal).then(async response => {
      if (controller.signal.aborted) return
      if (response.status === 401) { onExpired(); return }
      if (!response.ok) throw new Error()
      const blob = await response.blob()
      if (controller.signal.aborted) return
      url = URL.createObjectURL(blob)
      setPhotoUrl(url)
    }).catch(() => { if (!controller.signal.aborted) setPhotoError('Foto belum bisa dibuka. Tutup lalu coba lagi.') })
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url) }
  }, [photoId, token, onExpired])

  return { page, employees, namesFailed, cursor, history, loading, error, photoId, photoUrl, photoError, beginPageLoad, selectPhoto, setNamesFailed, setRevision, setCursor, setHistory }
}
