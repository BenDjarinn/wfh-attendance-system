const joinDateFormatter = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'UTC' })
export const formatJoinDate = (value: string) => joinDateFormatter.format(new Date(value))
const checkInFormatter = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' })
export const formatCheckIn = (value: string) => `${checkInFormatter.format(new Date(value))} WIB`
