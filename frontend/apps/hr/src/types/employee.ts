export type Employee = {
  id: number; nip: string; fullName: string; department: string; jobTitle: string
  phoneNumber: string | null; joinDate: string; user: { email: string; active: boolean }
}

