/**
 * Helpers for <input type="datetime-local">, which works in local time with no time zone,
 * as 'YYYY-MM-DDTHH:mm'. The API takes times with a zone, so convert on the way out.
 */

const pad = (value: number) => String(value).padStart(2, '0')

/** A Date as the input's value, in the viewer's local time. */
export function toDateTimeLocal(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/**
 * The input's local value as a UTC ISO string, like '2026-12-16T20:30:00.000Z'.
 * new Date() reads a date-time string with no zone as local time, which is what the input means.
 */
export function fromDateTimeLocal(value: string): string {
  return new Date(value).toISOString()
}
