export function businessDate(instant: Date, timeZone: string): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const read = (type: 'year' | 'month' | 'day') => parts.find((part) => part.type === type)!.value;
  // Represent the local calendar date as UTC midnight for Prisma's MySQL DATE field.
  return new Date(`${read('year')}-${read('month')}-${read('day')}T00:00:00.000Z`);
}
