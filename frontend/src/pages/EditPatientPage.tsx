import { Link, useNavigate, useParams } from 'react-router'

import { ApiError } from '@/api/client'
import { usePatient, useUpdatePatient } from '@/api/patients'
import { PatientForm } from '@/components/patients/form/PatientForm'
import {
  PATIENT_FORM_FIELDS,
  toFormValues,
  toPatientDetails,
} from '@/components/patients/form/patientFormSchema'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { fullName } from '@/lib/format'
import { showApiErrors } from '@/lib/forms'

export function EditPatientPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { data: patient, isPending, isPlaceholderData, isError, error, refetch } = usePatient(id)
  const updatePatient = useUpdatePatient(id)

  // Wait for the fresh record, not the list's cached copy: the form starts from these values,
  // and PUT replaces the whole record.
  if (isPending || isPlaceholderData) {
    return (
      <div className="space-y-6" aria-busy aria-label="Loading patient">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64" />
      </div>
    )
  }

  if (isError) {
    const notFound = error instanceof ApiError && (error.status === 404 || error.status === 422)
    return (
      <div className="space-y-3 py-12 text-center">
        <h1 className="text-2xl font-semibold">
          {notFound ? 'Patient not found' : "Couldn't load this patient"}
        </h1>
        {notFound ? (
          <Link to="/patients" className="text-primary text-sm hover:underline">
            Back to all patients
          </Link>
        ) : (
          <Button onClick={() => void refetch()}>Try again</Button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <title>{`Edit ${fullName(patient)}`}</title>
      <h1 className="text-2xl font-semibold">Edit {fullName(patient)}</h1>
      <PatientForm
        defaultValues={toFormValues(patient)}
        submitLabel="Save changes"
        cancelTo={`/patients/${id}`}
        allergiesReviewedAt={patient.allergies_reviewed_at}
        isSubmitting={updatePatient.isPending}
        onSubmit={(values, setError) =>
          updatePatient.mutate(toPatientDetails(values, patient), {
            onSuccess: () => void navigate(`/patients/${id}`),
            onError: (error) => showApiErrors(error, setError, PATIENT_FORM_FIELDS),
          })
        }
      />
    </div>
  )
}
