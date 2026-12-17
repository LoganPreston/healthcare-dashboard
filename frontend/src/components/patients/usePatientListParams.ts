import { useSearchParams } from 'react-router'

import { PATIENT_SORTS, PATIENT_STATUSES, type PatientSort, type PatientStatus } from '@/api/types'

export type PatientListState = {
  search: string
  status: PatientStatus | undefined
  sort: PatientSort
  page: number
}

const DEFAULT_SORT: PatientSort = 'name'

function isOneOf<T extends string>(values: readonly T[], value: string | null): value is T {
  return value !== null && (values as readonly string[]).includes(value)
}

/**
 * The list's search, filter, sort, and page, stored in the URL query string.
 *
 * The URL is the only copy of this state, so a refresh, a shared link, or the Back
 * button all restore the same view. Invalid values, like ?page=abc, fall back to defaults.
 */
export function usePatientListParams() {
  const [searchParams, setSearchParams] = useSearchParams()

  const pageParam = Number(searchParams.get('page'))
  const statusParam = searchParams.get('status')
  const sortParam = searchParams.get('sort')

  const state: PatientListState = {
    search: searchParams.get('search') ?? '',
    status: isOneOf(PATIENT_STATUSES, statusParam) ? statusParam : undefined,
    sort: isOneOf(PATIENT_SORTS, sortParam) ? sortParam : DEFAULT_SORT,
    page: Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1,
  }

  /**
   * Applies changes to the URL. Changing the search, filter, or sort returns to page 1.
   * Pass replace for per-keystroke updates, so typing doesn't fill the Back button history.
   */
  function update(changes: Partial<PatientListState>, { replace = false } = {}) {
    const next = { ...state, ...changes }
    if (changes.page === undefined) next.page = 1

    const params = new URLSearchParams()
    // Leave defaults out, so the plain /patients URL means the default view.
    if (next.search) params.set('search', next.search)
    if (next.status) params.set('status', next.status)
    if (next.sort !== DEFAULT_SORT) params.set('sort', next.sort)
    if (next.page > 1) params.set('page', String(next.page))
    setSearchParams(params, { replace })
  }

  return { state, update }
}
