import { ArrowLeftIcon, PencilIcon } from 'lucide-react'
import { Link, useParams } from 'react-router'

import { ApiError } from '@/api/client'
import { usePatient } from '@/api/patients'
import { PatientNotes } from '@/components/notes/PatientNotes'
import { DeletePatientButton } from '@/components/patients/DeletePatientButton'
import { PatientProfile } from '@/components/patients/PatientProfile'
import { PatientSummaryCard } from '@/components/patients/PatientSummaryCard'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { fullName } from '@/lib/format'

export function PatientDetailPage() {
  // The route is /patients/:id, so id is always present here.
  const { id = '' } = useParams()
  const { data: patient, isPending, isPlaceholderData, isError, error, refetch } = usePatient(id)

  // A malformed ID gets a 422 from the API and an unknown one a 404. Both mean the same to a user.
  const notFound = error instanceof ApiError && (error.status === 404 || error.status === 422)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/patients"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
        >
          <ArrowLeftIcon className="size-4" aria-hidden />
          All patients
        </Link>
        {/* Actions wait for the fresh record, since editing starts from it. */}
        {patient && !isPlaceholderData && (
          <div className="flex items-start gap-2">
            <Button variant="outline" asChild>
              <Link to={`/patients/${patient.id}/edit`}>
                <PencilIcon aria-hidden />
                Edit
              </Link>
            </Button>
            <DeletePatientButton patient={patient} />
          </div>
        )}
      </div>

      {isPending ? (
        <ProfileSkeleton />
      ) : notFound ? (
        <div className="space-y-2 py-12 text-center">
          <title>Patient not found</title>
          <h1 className="text-2xl font-semibold">Patient not found</h1>
          <p className="text-muted-foreground">
            This patient doesn't exist, or the link is incorrect.
          </p>
        </div>
      ) : isError ? (
        <div className="space-y-3 py-12 text-center">
          <p className="font-medium">Couldn't load this patient</p>
          <p className="text-muted-foreground text-sm">{error.message}</p>
          <Button onClick={() => void refetch()}>Try again</Button>
        </div>
      ) : (
        <>
          {/* React 19 moves a <title> rendered anywhere into the document head. */}
          <title>{`${fullName(patient)} · Patients`}</title>
          <PatientProfile patient={patient} />
          <PatientSummaryCard patientId={patient.id} />
          <PatientNotes patientId={patient.id} />
        </>
      )}
    </div>
  )
}

function ProfileSkeleton() {
  return (
    <div className="space-y-6" aria-busy aria-label="Loading patient">
      <div className="space-y-2">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-5 w-80" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-40" />
        ))}
      </div>
    </div>
  )
}
