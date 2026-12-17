import { PatientList } from '@/components/patients/PatientList'

export function PatientsPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Patients</h1>
      <PatientList />
    </div>
  )
}
