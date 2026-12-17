import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'

import { ApiError } from '@/api/client'

/**
 * Shows a failed request's errors on a form. A 422's field errors go next to their fields,
 * including nested ones like allergies.0.allergen. Anything else, like a network failure
 * or a 500, becomes one message for the whole form.
 *
 * `fields` lists the form's top-level fields; errors for anything else become the form message.
 */
export function showApiErrors<T extends FieldValues>(
  error: Error,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
) {
  const fieldErrors = error instanceof ApiError ? error.fieldErrors : {}
  let matched = false
  for (const [path, message] of Object.entries(fieldErrors)) {
    const topLevel = path.split('.')[0] as Path<T>
    if (!fields.includes(topLevel)) continue
    // Move focus to the first field with an error, as client-side validation does.
    setError(path as Path<T>, { type: 'server', message }, { shouldFocus: !matched })
    matched = true
  }
  if (!matched) setError('root', { type: 'server', message: error.message })
}
