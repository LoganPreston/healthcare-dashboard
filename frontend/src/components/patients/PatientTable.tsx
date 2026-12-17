import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from 'lucide-react'
import { Link } from 'react-router'

import type { Patient, PatientSort } from '@/api/types'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatDate, sortableName } from '@/lib/format'

import { StatusBadge } from './StatusBadge'

type SortField = 'name' | 'age' | 'last_visit' | 'status'

type SortableHeadProps = {
  field: SortField
  label: string
  sort: PatientSort
  onSortChange: (sort: PatientSort) => void
  className?: string
}

/** A column header that sorts by its field, ascending first, then descending on a second click. */
function SortableHead({ field, label, sort, onSortChange, className }: SortableHeadProps) {
  const direction = sort === field ? 'ascending' : sort === `-${field}` ? 'descending' : 'none'
  const Icon =
    direction === 'ascending'
      ? ArrowUpIcon
      : direction === 'descending'
        ? ArrowDownIcon
        : ArrowUpDownIcon

  return (
    <TableHead aria-sort={direction} className={className}>
      <button
        type="button"
        className="hover:bg-accent hover:text-accent-foreground -ml-2 inline-flex items-center gap-1 rounded-md px-2 py-1"
        onClick={() => onSortChange(direction === 'ascending' ? `-${field}` : field)}
      >
        {label}
        <Icon
          className={direction === 'none' ? 'text-muted-foreground/60 size-3.5' : 'size-3.5'}
          aria-hidden
        />
      </button>
    </TableHead>
  )
}

type PatientTableProps = {
  patients: Patient[]
  sort: PatientSort
  onSortChange: (sort: PatientSort) => void
}

export function PatientTable({ patients, sort, onSortChange }: PatientTableProps) {
  const headProps = { sort, onSortChange }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <SortableHead field="name" label="Name" {...headProps} />
          <SortableHead field="age" label="Age" className="w-24" {...headProps} />
          <SortableHead field="last_visit" label="Last visit" className="w-40" {...headProps} />
          <SortableHead field="status" label="Condition" className="w-36" {...headProps} />
        </TableRow>
      </TableHeader>
      <TableBody>
        {patients.map((patient) => (
          <TableRow key={patient.id}>
            <TableCell>
              <Link to={`/patients/${patient.id}`} className="font-medium hover:underline">
                {sortableName(patient)}
              </Link>
            </TableCell>
            <TableCell className="tabular-nums">{patient.age}</TableCell>
            <TableCell className="tabular-nums">
              {patient.last_visit_date ? (
                formatDate(patient.last_visit_date)
              ) : (
                <span className="text-muted-foreground">No visits</span>
              )}
            </TableCell>
            <TableCell>
              <StatusBadge status={patient.status} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
