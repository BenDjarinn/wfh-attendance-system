import { useCallback, useEffect, useRef, useState } from 'react'
import type { AttendanceStatus, Session, SessionPortal } from '../types'
import { clearStoredSession, readStoredSession, sessionExpiresAt, writeStoredSession } from '../utils/session-storage'

export function usePortalSession(portal: SessionPortal) {
  const [session, setSession] = useState<(Session & { id: object }) | null>(() => {
    const stored = readStoredSession(portal)
    return stored ? { ...stored, id: {} } : null
  })
  const [error, setError] = useState('')
  const active = useRef<object | null>(session?.id ?? null)
  const onLogin = useCallback((value: Session) => {
    const id = {}
    active.current = id
    setError('')
    writeStoredSession(portal, value)
    setSession({ ...value, id })
  }, [portal])
  const onLogout = useCallback(() => { active.current = null; clearStoredSession(portal); setSession(null); setError('') }, [portal])
  const onExpired = useCallback(() => {
    if (!session || active.current !== session.id) return
    active.current = null
    clearStoredSession(portal)
    setSession(null)
    setError('Sesi berakhir. Silakan masuk lagi.')
  }, [session, portal])
  const onProfileCompleted = useCallback(() => {
    if (!session || active.current !== session.id) return
    const updated = { ...session, needsEmployeeProfile: false }
    writeStoredSession(portal, updated)
    setSession(updated)
  }, [session, portal])
  const onAttendanceRecorded = useCallback((attendanceStatus: AttendanceStatus) => {
    if (portal !== 'employee' || !session || active.current !== session.id) return
    const updated = { ...session, attendanceStatus }
    writeStoredSession(portal, updated)
    setSession(updated)
  }, [session, portal])
  useEffect(() => {
    if (!session) return
    const expiresAt = sessionExpiresAt(session.accessToken, portal)
    if (expiresAt === null) return
    const checkExpiry = () => { if (Date.now() >= expiresAt) onExpired() }
    const timer = window.setTimeout(checkExpiry, Math.min(Math.max(expiresAt - Date.now(), 0), 2_147_483_647))
    window.addEventListener('focus', checkExpiry)
    document.addEventListener('visibilitychange', checkExpiry)
    return () => { clearTimeout(timer); window.removeEventListener('focus', checkExpiry); document.removeEventListener('visibilitychange', checkExpiry) }
  }, [session, portal, onExpired])
  return { session, error, setError, onLogin, onLogout, onExpired, onProfileCompleted, onAttendanceRecorded }
}
