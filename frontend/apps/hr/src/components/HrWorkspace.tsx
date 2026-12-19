import { useState } from 'react'
import { PortalBrand } from '@absensi/ui'
import EmployeeManagement from '../pages/EmployeeManagementPage'
import HrDashboard from '../pages/AttendanceHistoryPage'
import { HR_ACTIVE_TAB_KEY, clearHrActiveTab } from '../utils/hr-navigation'
import '../hr.css'

type Section = 'employees' | 'attendances'

function readActiveTab(): Section {
  try {
    return window.sessionStorage.getItem(HR_ACTIVE_TAB_KEY) === 'attendances' ? 'attendances' : 'employees'
  } catch { return 'employees' }
}

export default function HrWorkspace({ token, onExpired, onLogout }: {
  token: string; onExpired: () => void; onLogout: () => void
}) {
  const [section, setSection] = useState<Section>(readActiveTab)
  function selectSection(next: Section) {
    setSection(next)
    try { window.sessionStorage.setItem(HR_ACTIVE_TAB_KEY, next) } catch { /* Navigation still works when storage is disabled. */ }
  }
  function logout() {
    clearHrActiveTab()
    onLogout()
  }
  return <main className="hr-shell">
    <header className="hr-header"><div><PortalBrand portal="hr" /><h1>Ruang HRD</h1></div><button type="button" className="button-secondary" onClick={logout}>Keluar</button></header>
    <nav className="hr-navigation" aria-label="Menu HR">
      <button type="button" aria-current={section === 'employees' ? 'page' : undefined} onClick={() => selectSection('employees')}>Karyawan</button>
      <button type="button" aria-current={section === 'attendances' ? 'page' : undefined} onClick={() => selectSection('attendances')}>Riwayat absensi</button>
    </nav>
    {section === 'employees' ? <EmployeeManagement token={token} onExpired={onExpired} /> : <HrDashboard token={token} onExpired={onExpired} />}
  </main>
}
