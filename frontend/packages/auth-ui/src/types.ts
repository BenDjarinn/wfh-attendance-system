export type Role = 'HR_ADMIN' | 'EMPLOYEE'
export type SessionPortal = 'hr' | 'employee'
export type AttendanceStatus = 'recorded' | 'already-recorded'
export type Session = { role: Role; accessToken: string; needsEmployeeProfile?: boolean; attendanceStatus?: AttendanceStatus }
