import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { attendanceSchema } from '@absensi/forms'
import type { AttendanceStatus } from '@absensi/auth-ui'
import { submitAttendance } from '../api/attendance-api'

const attendanceMessages: Record<AttendanceStatus, string> = {
  recorded: 'Absensi berhasil dicatat. Setelah keluar, kamu bisa login lagi 24 jam sejak absensi ini.',
  'already-recorded': 'Kamu sudah absen untuk hari ini.',
}

export function useAttendanceForm(token: string, onExpired: () => void, attendanceStatus: AttendanceStatus | undefined, onRecorded: (status: AttendanceStatus) => void) {
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [token])
  const { register, handleSubmit, reset, formState: { errors, isSubmitting: pending } } = useForm({
    resolver: zodResolver(attendanceSchema), mode: 'onTouched',
  })
  const done = attendanceStatus !== undefined
  const [message, setMessage] = useState(() => attendanceStatus ? attendanceMessages[attendanceStatus] : '')
  const [failed, setFailed] = useState(false)

  async function submit({ photo }: { photo: File }) {
    if (request.current || done) return
    setFailed(true)
    setMessage('')
    const controller = new AbortController()
    request.current = controller
    try {
      const response = await submitAttendance(token, photo, controller.signal)
      if (controller.signal.aborted) return
      if (response.status === 401) { onExpired(); return }
      if (response.status === 409 || response.ok) {
        setFailed(false)
        const status = response.ok ? 'recorded' : 'already-recorded'
        onRecorded(status)
        reset()
        setMessage(attendanceMessages[status])
      } else if (response.status === 400) setMessage('Foto ditolak. Coba pilih JPEG, PNG, atau WebP lain yang bisa dibuka.')
      else if (response.status === 413) setMessage('Ukuran foto maksimal 5 MiB.')
      else setMessage('Absensi belum bisa dikirim. Coba lagi nanti.')
    } catch {
      if (!controller.signal.aborted) setMessage('Hasil pengiriman belum diketahui. Coba kirim ulang untuk mengecek.')
    } finally {
      if (request.current === controller) request.current = null
    }
  }

  return { register, handleSubmit, errors, pending, done, message, failed, setMessage, submit }
}
