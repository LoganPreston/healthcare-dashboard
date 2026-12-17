import type { Patient, PatientStatus } from '@/api/types'

const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

/**
 * Formats a date-only string like '2026-04-04' as 'Apr 4, 2026'.
 *
 * new Date('2026-04-04') reads the string as midnight UTC, which shows as April 3 in US
 * time zones. Building the date from its parts keeps it on the same calendar day.
 */
export function formatDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!match) return isoDate
  const [, year, month, day] = match.map(Number)
  return dateFormat.format(new Date(year ?? 0, (month ?? 1) - 1, day ?? 1))
}

const dateTimeFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

/** Formats a timestamp like '2026-12-05T20:41:00Z' in the viewer's time zone. */
export function formatDateTime(isoDateTime: string): string {
  return dateTimeFormat.format(new Date(isoDateTime))
}

/** Formats a stored E.164 US number like '+18005550100' as '(800) 555-0100'. */
export function formatPhone(e164: string): string {
  const match = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164)
  return match ? `(${match[1]}) ${match[2]}-${match[3]}` : e164
}

/** 'Barnes, Michelle', the order clinical lists sort by. */
export function sortableName(patient: Pick<Patient, 'first_name' | 'last_name'>): string {
  return `${patient.last_name}, ${patient.first_name}`
}

/** 'Michelle Meredith Barnes', for headings. */
export function fullName(
  patient: Pick<Patient, 'first_name' | 'middle_name' | 'last_name'>,
): string {
  return [patient.first_name, patient.middle_name, patient.last_name].filter(Boolean).join(' ')
}

export const STATUS_LABELS: Record<PatientStatus, string> = {
  critical: 'Critical',
  serious: 'Serious',
  fair: 'Fair',
  good: 'Good',
  undetermined: 'Undetermined',
}
