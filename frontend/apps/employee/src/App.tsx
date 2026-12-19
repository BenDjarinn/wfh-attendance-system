import { Login, usePortalSession } from '@absensi/auth-ui'
import AttendancePage from './pages/AttendancePage'
import './employee.css'

export default function App() {
  const { session, error, onLogin, onLogout, onExpired, onProfileCompleted, onAttendanceRecorded } = usePortalSession('employee')
  if (!session) return <Login expectedRole="EMPLOYEE" title="Masuk karyawan" error={error} onLogin={onLogin} />
  return <AttendancePage token={session.accessToken} needsProfile={session.needsEmployeeProfile} attendanceStatus={session.attendanceStatus} onRecorded={onAttendanceRecorded} onExpired={onExpired} onLogout={onLogout} onProfileComplete={onProfileCompleted} />
}
