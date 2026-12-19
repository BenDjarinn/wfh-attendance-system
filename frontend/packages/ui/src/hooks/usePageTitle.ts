import { useEffect } from 'react'

export type Portal = 'hr' | 'employee'
export const portalNames = { hr: 'HRD Monitoring Dashboard', employee: 'WFH Attendance Portal' } as const

export function usePageTitle(portal: Portal, page: string) {
  useEffect(() => { document.title = `${portalNames[portal]} — ${page}` }, [portal, page])
}
