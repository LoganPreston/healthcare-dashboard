import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { apiFetch } from './client'
import type { Page, Patient, PatientDetails, PatientListParams } from './types'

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

export function usePatient(id: string) {
  const queryClient = useQueryClient()
  // Explicit type: otherwise TypeScript infers the data type from placeholderData below.
  return useQuery<Patient>({
    queryKey: patientKeys.detail(id),
    queryFn: ({ signal }) => apiFetch<Patient>(`/patients/${id}`, { signal }),
    // List pages already hold full patient records. If this patient is in one, show it
    // immediately while the fresh copy loads, so opening a patient from the list is instant.
    placeholderData: () => {
      for (const [, page] of queryClient.getQueriesData<Page<Patient>>({
        queryKey: patientKeys.lists(),
      })) {
        const match = page?.items.find((patient) => patient.id === id)
        if (match) return match
      }
      return undefined
    },
  })
}

export function useCreatePatient() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (patient: PatientDetails) =>
      apiFetch<Patient>('/patients', { method: 'POST', body: JSON.stringify(patient) }),
    onSuccess: async (created) => {
      queryClient.setQueryData(patientKeys.detail(created.id), created)
      // Lists and dashboard counts now include the new patient.
      await queryClient.invalidateQueries({ queryKey: patientKeys.lists() })
    },
  })
}

export function useUpdatePatient(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (patient: PatientDetails) =>
      apiFetch<Patient>(`/patients/${id}`, { method: 'PUT', body: JSON.stringify(patient) }),
    onSuccess: async (updated) => {
      // The response is the saved patient, so the detail page can use it without refetching.
      queryClient.setQueryData(patientKeys.detail(id), updated)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: patientKeys.lists() }),
        // The summary repeats profile details, like status and allergies.
        queryClient.invalidateQueries({ queryKey: [...patientKeys.detail(id), 'summary'] }),
      ])
    },
  })
}

export function useDeletePatient(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => apiFetch<void>(`/patients/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      // Drop the patient, its notes, and its summary from the cache, then refresh lists.
      queryClient.removeQueries({ queryKey: patientKeys.detail(id) })
      await queryClient.invalidateQueries({ queryKey: patientKeys.lists() })
    },
  })
}
