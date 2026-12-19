export const HR_ACTIVE_TAB_KEY = 'wfh.hr.active-tab.v1'

export function clearHrActiveTab() {
  try { window.sessionStorage.removeItem(HR_ACTIVE_TAB_KEY) } catch { /* Session cleanup still works when storage is disabled. */ }
}
