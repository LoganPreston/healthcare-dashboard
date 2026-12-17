import { useNavigate } from 'react-router'

import { useCreatePatient } from '@/api/patients'
import { PatientForm } from '@/components/patients/form/PatientForm'
import {
  PATIENT_FORM_FIELDS,
  toFormValues,
  toPatientDetails,
} from '@/components/patients/form/patientFormSchema'
import { showApiErrors } from '@/lib/forms'

export function NewPatientPage() {
  const navigate = useNavigate()
  const createPatient = useCreatePatient()

  return (
    <div className="space-y-6">
      <title>New patient</title>
      <h1 className="text-2xl font-semibold">New patient</h1>
      <PatientForm
        defaultValues={toFormValues()}
        submitLabel="Create patient"
        cancelTo="/patients"
        isSubmitting={createPatient.isPending}
        onSubmit={(values, setError) =>
          createPatient.mutate(toPatientDetails(values), {
            onSuccess: (patient) => void navigate(`/patients/${patient.id}`),
            onError: (error) => showApiErrors(error, setError, PATIENT_FORM_FIELDS),
          })
        }
      />
    </div>
  )
}
