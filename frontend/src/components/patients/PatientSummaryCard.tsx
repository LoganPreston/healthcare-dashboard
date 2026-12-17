import { usePatientSummary } from '@/api/notes'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDateTime } from '@/lib/format'

/** The server-generated summary. It refreshes whenever a note is added or deleted. */
export function PatientSummaryCard({ patientId }: { patientId: string }) {
  const { data, isPending, isError, error, refetch } = usePatientSummary(patientId)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Summary</CardTitle>
        {data && (
          <CardDescription>
            From the profile and {data.note_count} {data.note_count === 1 ? 'note' : 'notes'} ·
            Generated {formatDateTime(data.generated_at)}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent>
        {isPending ? (
          <div className="space-y-2" aria-busy aria-label="Loading summary">
            <Skeleton className="h-4" />
            <Skeleton className="h-4" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ) : isError ? (
          <div className="space-y-2">
            <p className="text-muted-foreground text-sm">
              Couldn't load the summary: {error.message}
            </p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <div className="max-w-prose space-y-3 text-sm leading-relaxed">
            {/* The server separates paragraphs with blank lines. */}
            {data.summary.split(/\n\s*\n/).map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
