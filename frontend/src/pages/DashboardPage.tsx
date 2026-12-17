import { ArrowRightIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { usePatients } from '@/api/patients'
import { PATIENT_STATUSES, type PatientStatus } from '@/api/types'
import { StatusBadge, STATUS_DOT_COLORS } from '@/components/patients/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate, sortableName, STATUS_LABELS } from '@/lib/format'
import { cn } from '@/lib/utils'

const RECENT_VISIT_COUNT = 5

const numberFormat = new Intl.NumberFormat('en-US')

type StatTileProps = {
  label: ReactNode
  value: number | undefined
  isError: boolean
  /** Where the tile links, like the patient list filtered to this status. */
  to: string
}

/** One number with its label. Proportional digits, since nothing aligns in a column here. */
function StatTile({ label, value, isError, to }: StatTileProps) {
  return (
    <Link
      to={to}
      className="bg-card hover:bg-accent focus-visible:bg-accent rounded-xl border p-4 transition-colors"
    >
      <p className="text-muted-foreground flex items-center gap-1.5 text-sm">{label}</p>
      <div className="mt-1 text-3xl font-semibold">
        {value !== undefined ? (
          numberFormat.format(value)
        ) : isError ? (
          <span className="text-muted-foreground text-base font-normal">Unavailable</span>
        ) : (
          <Skeleton className="mt-1 h-8 w-16" />
        )}
      </div>
    </Link>
  )
}

/** A tile that fetches its own count: one page of one patient, read for its total. */
function StatusTile({ status }: { status: PatientStatus }) {
  const { data, isError } = usePatients({ status, page_size: 1 })
  return (
    <StatTile
      label={
        <>
          <span className={cn('size-1.5 rounded-full', STATUS_DOT_COLORS[status])} aria-hidden />
          {STATUS_LABELS[status]}
        </>
      }
      value={data?.total}
      isError={isError}
      to={`/patients?status=${status}`}
    />
  )
}

export function DashboardPage() {
  // Most recent visits first. This query's total is also the overall patient count.
  const recent = usePatients({ sort: '-last_visit', page_size: RECENT_VISIT_COUNT })

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Dashboard</h1>

      <section
        aria-label="Patients by condition"
        className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6"
      >
        <StatTile
          label="Total patients"
          value={recent.data?.total}
          isError={recent.isError}
          to="/patients"
        />
        {PATIENT_STATUSES.map((status) => (
          <StatusTile key={status} status={status} />
        ))}
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Recent visits</CardTitle>
          <CardAction>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/patients?sort=-last_visit">
                View all
                <ArrowRightIcon aria-hidden />
              </Link>
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          {recent.isPending ? (
            <div className="space-y-3" aria-busy aria-label="Loading recent visits">
              {Array.from({ length: RECENT_VISIT_COUNT }, (_, index) => (
                <Skeleton key={index} className="h-9" />
              ))}
            </div>
          ) : recent.isError ? (
            <div className="space-y-3 py-6 text-center">
              <p className="text-muted-foreground text-sm">Couldn't load recent visits.</p>
              <Button variant="outline" size="sm" onClick={() => void recent.refetch()}>
                Try again
              </Button>
            </div>
          ) : recent.data.items.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">No visits yet.</p>
          ) : (
            <ul className="-mx-2 divide-y">
              {recent.data.items.map((patient) => (
                <li key={patient.id}>
                  <Link
                    to={`/patients/${patient.id}`}
                    className="hover:bg-accent flex items-center gap-3 rounded-md px-2 py-2.5"
                  >
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {sortableName(patient)}
                    </span>
                    <span className="text-muted-foreground hidden text-sm sm:inline">
                      {patient.last_visit_date && formatDate(patient.last_visit_date)}
                    </span>
                    <StatusBadge status={patient.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
