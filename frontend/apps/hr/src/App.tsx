import { useEffect, useState } from 'react'
import { Login, usePortalSession } from '@absensi/auth-ui'
import HrWorkspace from './components/HrWorkspace'
import HrRegistration from './pages/HrRegistrationPage'
import { clearHrActiveTab } from './utils/hr-navigation'

export default function App() {
  const { session, error, setError, onLogin, onLogout, onExpired } = usePortalSession('hr')
  const [registering, setRegistering] = useState(false)
  useEffect(() => {
    if (!session) clearHrActiveTab()
  }, [session])
  if (session) return <HrWorkspace token={session.accessToken} onExpired={onExpired} onLogout={onLogout} />
  if (registering) return <HrRegistration onLogin={() => setRegistering(false)} />
  return <Login expectedRole="HR_ADMIN" title="Masuk HR" error={error} onRegister={() => { setError(''); setRegistering(true) }} onLogin={onLogin} />
}
