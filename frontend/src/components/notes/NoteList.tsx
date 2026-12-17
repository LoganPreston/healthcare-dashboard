import { Trash2Icon } from 'lucide-react'

import type { PatientNote } from '@/api/types'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'

// A note entered more than an hour after the observation counts as backdated.
const BACKDATED_AFTER_MS = 60 * 60 * 1000

type NoteListProps = {
  notes: PatientNote[]
  onDelete: (noteId: string) => void
  /** The note being deleted, shown faded until the list refreshes. */
  deletingId: string | undefined
}

export function NoteList({ notes, onDelete, deletingId }: NoteListProps) {
  return (
    <ol className="divide-y">
      {notes.map((note) => {
        const recorded = formatDateTime(note.recorded_at)
        const backdated =
          new Date(note.created_at).getTime() - new Date(note.recorded_at).getTime() >
          BACKDATED_AFTER_MS

        return (
          <li
            key={note.id}
            className={cn('flex gap-3 py-3', deletingId === note.id && 'opacity-50')}
          >
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-muted-foreground text-xs">
                <time dateTime={note.recorded_at} className="text-foreground font-medium">
                  {recorded}
                </time>
                {/* Backdated notes show when they were written, so the record is honest about it. */}
                {backdated && <> · Added {formatDateTime(note.created_at)}</>}
              </p>
              <p className="text-sm break-words whitespace-pre-wrap">{note.text}</p>
            </div>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground shrink-0"
                  aria-label={`Delete note from ${recorded}`}
                  disabled={deletingId === note.id}
                >
                  <Trash2Icon aria-hidden />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete this note?</AlertDialogTitle>
                  <AlertDialogDescription>
                    The note from {recorded} is removed permanently. You can't undo this.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction variant="destructive" onClick={() => onDelete(note.id)}>
                    Delete note
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </li>
        )
      })}
    </ol>
  )
}
