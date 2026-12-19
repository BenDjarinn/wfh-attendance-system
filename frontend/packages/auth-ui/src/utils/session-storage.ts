import type { Session, SessionPortal } from '../types'

export const sessionStorageKey = (portal: SessionPortal) => `wfh.session.${portal}.v1`

// Expiry is a UI hint only. The backend verifies signature, portal and current account state.
export function sessionExpiresAt(token: string, portal: SessionPortal): number | null {
  try {
    const parts = token.split('.')
    if (parts.length !== 3 || parts.some(part => !part)) return null
    const payload: unknown = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))
    if (!payload || typeof payload !== 'object' || !('exp' in payload) || typeof payload.exp !== 'number'
      || !Number.isSafeInteger(payload.exp) || payload.exp <= 0) return null
    if ('portal' in payload && payload.portal !== portal) return null
    return payload.exp * 1000
  } catch { return null }
}

export function clearStoredSession(portal: SessionPortal) {
  try { window.sessionStorage.removeItem(sessionStorageKey(portal)) } catch { /* Storage may be disabled. */ }
}

export function readStoredSession(portal: SessionPortal): Session | null {
  const role = portal === 'hr' ? 'HR_ADMIN' : 'EMPLOYEE'
  try {
    const raw = window.sessionStorage.getItem(sessionStorageKey(portal))
    if (!raw) return null
    const data: unknown = JSON.parse(raw)
    if (!data || typeof data !== 'object' || !('version' in data) || data.version !== 1
      || !('portal' in data) || data.portal !== portal || !('role' in data)
      || data.role !== role
      || !('accessToken' in data) || typeof data.accessToken !== 'string' || data.accessToken.length > 16_384
      || ('needsEmployeeProfile' in data && typeof data.needsEmployeeProfile !== 'boolean')
      || ('attendanceStatus' in data && (portal !== 'employee' || (data.attendanceStatus !== 'recorded' && data.attendanceStatus !== 'already-recorded')))) throw new Error('Invalid session')
    const expiresAt = sessionExpiresAt(data.accessToken, portal)
    if (expiresAt === null || expiresAt <= Date.now()) throw new Error('Expired session')
    return { role, accessToken: data.accessToken,
      ...('needsEmployeeProfile' in data ? { needsEmployeeProfile: data.needsEmployeeProfile === true } : {}),
      ...('attendanceStatus' in data && (data.attendanceStatus === 'recorded' || data.attendanceStatus === 'already-recorded') ? { attendanceStatus: data.attendanceStatus } : {}) }
  } catch { clearStoredSession(portal); return null }
}

export function writeStoredSession(portal: SessionPortal, session: Session) {
  try {
    // Only persist valid server-shaped sessions; never serialize form values or the in-memory identity.
    const expiresAt = sessionExpiresAt(session.accessToken, portal)
    if (session.role !== (portal === 'hr' ? 'HR_ADMIN' : 'EMPLOYEE') || expiresAt === null || expiresAt <= Date.now()) {
      clearStoredSession(portal)
      return
    }
    window.sessionStorage.setItem(sessionStorageKey(portal), JSON.stringify({
      version: 1, portal, role: session.role, accessToken: session.accessToken,
      ...(session.needsEmployeeProfile !== undefined ? { needsEmployeeProfile: session.needsEmployeeProfile } : {}),
      ...(portal === 'employee' && session.attendanceStatus !== undefined ? { attendanceStatus: session.attendanceStatus } : {}),
    }))
  } catch { /* Login remains available in memory when storage is unavailable. */ }
}
