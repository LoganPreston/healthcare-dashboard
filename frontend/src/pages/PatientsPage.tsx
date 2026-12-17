import { PlusIcon } from 'lucide-react'
import { Link } from 'react-router'

import { PatientList } from '@/components/patients/PatientList'
import { Button } from '@/components/ui/button'

export function PatientsPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Patients</h1>
        <Button asChild>
          <Link to="/patients/new">
            <PlusIcon aria-hidden />
            New patient
          </Link>
        </Button>
      </div>
      <PatientList />
    </div>
  )
}
