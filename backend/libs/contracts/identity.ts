export interface Identity {
  userId: number;
  role: 'HR_ADMIN' | 'EMPLOYEE';
  employeeId: number | null;
}
