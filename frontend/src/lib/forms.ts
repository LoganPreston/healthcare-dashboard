import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'

import { ApiError } from '@/api/client'

/**
 * Shows a failed request's errors on a form. A 422's field errors go next to their fields;
 * anything else, like a network failure or a 500, becomes one message for the whole form.
 */
export function showApiErrors<T extends FieldValues>(
  error: Error,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
) {
  const fieldErrors = error instanceof ApiError ? error.fieldErrors : {}
  let matched = false
  for (const field of fields) {
    const message = fieldErrors[field]
    if (message) {
      // Move focus to the first field with an error, as client-side validation does.
      setError(field, { type: 'server', message }, { shouldFocus: !matched })
      matched = true
    }
  }
  if (!matched) setError('root', { type: 'server', message: error.message })
}
