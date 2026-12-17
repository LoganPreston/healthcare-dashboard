import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { apiFetch } from './client'
import type { Page, Patient, PatientListParams } from './types'

/**
 * Query keys for patient data, built from one prefix. Invalidating
 * patientKeys.all refreshes every list and detail after a write.
 */
export const patientKeys = {
  all: ['patients'] as const,
  lists: () => [...patientKeys.all, 'list'] as const,
  list: (params: PatientListParams) => [...patientKeys.lists(), params] as const,
  detail: (id: string) => [...patientKeys.all, 'detail', id] as const,
}

function toQueryString(params: PatientListParams): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  const text = query.toString()
  return text ? `?${text}` : ''
}

export function usePatients(params: PatientListParams) {
  return useQuery({
    queryKey: patientKeys.list(params),
    // signal lets TanStack Query cancel a request whose result is no longer needed.
    queryFn: ({ signal }) =>
      apiFetch<Page<Patient>>(`/patients${toQueryString(params)}`, { signal }),
    // Keep showing the current page while the next one loads, instead of flashing a spinner.
    placeholderData: keepPreviousData,
  })
}
