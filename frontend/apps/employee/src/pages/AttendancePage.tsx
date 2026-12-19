import { PortalBrand } from '@absensi/ui'
import type { AttendanceStatus } from '@absensi/auth-ui'
import AttendanceForm from '../components/AttendanceForm'
import OwnProfileForm from '../components/OwnProfileForm'

export default function AttendancePage({ token, needsProfile = false, attendanceStatus, onRecorded, onExpired, onLogout, onProfileComplete }: { token: string; needsProfile?: boolean; attendanceStatus?: AttendanceStatus; onRecorded: (status: AttendanceStatus) => void; onExpired: () => void; onLogout: () => void; onProfileComplete: () => void }) {
  return <main className="employee-shell"><header className="employee-header"><div><PortalBrand portal="employee" /><h1>Absensi karyawan</h1></div><button type="button" className="button-secondary" onClick={onLogout}>Keluar</button></header>{needsProfile ? <OwnProfileForm token={token} onExpired={onExpired} onComplete={onProfileComplete} /> : <AttendanceForm token={token} attendanceStatus={attendanceStatus} onRecorded={onRecorded} onExpired={onExpired} />}</main>
}
