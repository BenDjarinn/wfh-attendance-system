export function loginLimitMessage(data: unknown): string {
  if (data && typeof data === 'object' && 'code' in data && data.code === 'EMPLOYEE_LOGIN_COOLDOWN'
    && 'retryAt' in data && typeof data.retryAt === 'string' && Number.isFinite(Date.parse(data.retryAt))) {
    const time = new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Jakarta',
    }).format(new Date(data.retryAt))
    return `Kamu sudah absen. Bisa masuk lagi pada ${time} WIB (24 jam sejak absensi terakhir).`
  }
  return 'Terlalu banyak percobaan. Coba lagi nanti.'
}
