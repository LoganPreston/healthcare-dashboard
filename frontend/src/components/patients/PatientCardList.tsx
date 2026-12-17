import { ChevronRightIcon } from 'lucide-react'
import { Link } from 'react-router'

import type { Patient } from '@/api/types'
import { formatDate, sortableName } from '@/lib/format'

import { StatusBadge } from './StatusBadge'

/** The patient list for narrow screens: one tappable row per patient instead of table columns. */
export function PatientCardList({ patients }: { patients: Patient[] }) {
  return (
    <ul className="divide-y rounded-lg border">
      {patients.map((patient) => (
        <li key={patient.id}>
          <Link
            to={`/patients/${patient.id}`}
            className="hover:bg-accent focus-visible:bg-accent flex items-center gap-3 p-3"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium">{sortableName(patient)}</span>
                <StatusBadge status={patient.status} />
              </div>
              <p className="text-muted-foreground text-sm">
                Age {patient.age} ·{' '}
                {patient.last_visit_date
                  ? `Last visit ${formatDate(patient.last_visit_date)}`
                  : 'No visits'}
              </p>
            </div>
            <ChevronRightIcon className="text-muted-foreground size-4 shrink-0" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  )
}
