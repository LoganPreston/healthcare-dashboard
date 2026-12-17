import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { apiFetch } from './client'
import { patientKeys } from './patients'
import type { Page, PatientNote, PatientNoteDetails, PatientSummary } from './types'

const NOTES_PAGE_SIZE = 20

/**
 * Notes and the summary sit under the patient's detail key, so invalidating
 * patientKeys.detail(id) refreshes the patient, its notes, and its summary together.
 */
export const noteKeys = {
  list: (patientId: string) => [...patientKeys.detail(patientId), 'notes'] as const,
  summary: (patientId: string) => [...patientKeys.detail(patientId), 'summary'] as const,
}

/** A patient's notes, newest first, loaded a page at a time as the user asks for older ones. */
export function usePatientNotes(patientId: string) {
  return useInfiniteQuery({
    queryKey: noteKeys.list(patientId),
    queryFn: ({ pageParam, signal }) =>
      apiFetch<Page<PatientNote>>(
        `/patients/${patientId}/notes?page=${pageParam}&page_size=${NOTES_PAGE_SIZE}`,
        { signal },
      ),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.page_size < last.total ? last.page + 1 : undefined,
  })
}

export function usePatientSummary(patientId: string) {
  return useQuery({
    queryKey: noteKeys.summary(patientId),
    queryFn: ({ signal }) => apiFetch<PatientSummary>(`/patients/${patientId}/summary`, { signal }),
  })
}

/** After a note changes, refetch the notes and the summary, which quotes recent notes. */
function useInvalidateNotes(patientId: string) {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: noteKeys.list(patientId) }),
      queryClient.invalidateQueries({ queryKey: noteKeys.summary(patientId) }),
    ])
}

export function useCreateNote(patientId: string) {
  const invalidate = useInvalidateNotes(patientId)
  return useMutation({
    mutationFn: (note: PatientNoteDetails) =>
      apiFetch<PatientNote>(`/patients/${patientId}/notes`, {
        method: 'POST',
        body: JSON.stringify(note),
      }),
    // Returning the promise keeps the mutation pending until the list shows the new note.
    onSuccess: invalidate,
  })
}

export function useDeleteNote(patientId: string) {
  const invalidate = useInvalidateNotes(patientId)
  return useMutation({
    mutationFn: (noteId: string) =>
      apiFetch<void>(`/patients/${patientId}/notes/${noteId}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
}
