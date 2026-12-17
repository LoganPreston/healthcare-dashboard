import { useDeleteNote, usePatientNotes } from '@/api/notes'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

import { NoteForm } from './NoteForm'
import { NoteList } from './NoteList'

export function PatientNotes({ patientId }: { patientId: string }) {
  const notes = usePatientNotes(patientId)
  const deleteNote = useDeleteNote(patientId)

  const total = notes.data?.pages[0]?.total
  const items = notes.data?.pages.flatMap((page) => page.items) ?? []

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notes{total ? ` (${total})` : ''}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <NoteForm patientId={patientId} />

        {deleteNote.isError && (
          <p className="text-destructive text-sm" role="alert">
            Couldn't delete the note: {deleteNote.error.message}
          </p>
        )}

        {notes.isPending ? (
          <div className="space-y-3" aria-busy aria-label="Loading notes">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : notes.isError ? (
          <div className="space-y-2 text-center">
            <p className="text-muted-foreground text-sm">
              Couldn't load notes: {notes.error.message}
            </p>
            <Button variant="outline" size="sm" onClick={() => void notes.refetch()}>
              Try again
            </Button>
          </div>
        ) : items.length === 0 ? (
          <p className="text-muted-foreground text-sm">No notes yet.</p>
        ) : (
          <div className="space-y-3">
            <NoteList
              notes={items}
              onDelete={(noteId) => deleteNote.mutate(noteId)}
              deletingId={deleteNote.isPending ? deleteNote.variables : undefined}
            />
            {notes.hasNextPage && (
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                disabled={notes.isFetchingNextPage}
                onClick={() => void notes.fetchNextPage()}
              >
                {notes.isFetchingNextPage ? 'Loading older notes' : 'Show older notes'}
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
