import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { useCreateNote } from '@/api/notes'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { fromDateTimeLocal, toDateTimeLocal } from '@/lib/datetime'
import { showApiErrors } from '@/lib/forms'

const MAX_NOTE_LENGTH = 10_000
// Matches the server's allowance for clock differences between browser and server.
const CLOCK_SKEW_MS = 5 * 60 * 1000

// Mirrors PatientNoteDetails in app/models.py, so most mistakes are caught before a request.
// The server checks again, and its errors show on the same fields.
const noteSchema = z.object({
  recorded_at: z
    .string()
    .min(1, 'Enter when this was observed')
    .refine((value) => !Number.isNaN(new Date(value).getTime()), 'Enter a valid date and time')
    .refine(
      (value) => new Date(value).getTime() <= Date.now() + CLOCK_SKEW_MS,
      "Note time can't be in the future",
    ),
  text: z
    .string()
    .trim()
    .min(1, 'Enter the note')
    .max(MAX_NOTE_LENGTH, 'Notes can be up to 10,000 characters'),
})

type NoteFormValues = z.infer<typeof noteSchema>

const emptyNote = (): NoteFormValues => ({ recorded_at: toDateTimeLocal(new Date()), text: '' })

export function NoteForm({ patientId }: { patientId: string }) {
  const createNote = useCreateNote(patientId)
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<NoteFormValues>({ resolver: zodResolver(noteSchema), defaultValues: emptyNote() })

  const onSubmit = handleSubmit((values) =>
    createNote.mutate(
      { recorded_at: fromDateTimeLocal(values.recorded_at), text: values.text },
      {
        // Start the next note fresh, with the time set to now again.
        onSuccess: () => reset(emptyNote()),
        onError: (error) => showApiErrors(error, setError, ['recorded_at', 'text']),
      },
    ),
  )

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="space-y-3" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="note-text">New note</Label>
        <Textarea
          id="note-text"
          rows={4}
          placeholder="Observations, treatment, follow-up"
          aria-invalid={Boolean(errors.text)}
          aria-describedby={errors.text ? 'note-text-error' : undefined}
          {...register('text')}
        />
        {errors.text && (
          <p id="note-text-error" className="text-destructive text-sm">
            {errors.text.message}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <Label htmlFor="note-recorded-at">Observed at</Label>
          <Input
            id="note-recorded-at"
            type="datetime-local"
            className="w-auto"
            max={toDateTimeLocal(new Date())}
            aria-invalid={Boolean(errors.recorded_at)}
            aria-describedby={errors.recorded_at ? 'note-recorded-at-error' : undefined}
            {...register('recorded_at')}
          />
          {errors.recorded_at && (
            <p id="note-recorded-at-error" className="text-destructive text-sm">
              {errors.recorded_at.message}
            </p>
          )}
        </div>
        <Button type="submit" disabled={createNote.isPending}>
          {createNote.isPending ? 'Adding note' : 'Add note'}
        </Button>
      </div>

      {errors.root && (
        <p className="text-destructive text-sm" role="alert">
          {errors.root.message}
        </p>
      )}
    </form>
  )
}
