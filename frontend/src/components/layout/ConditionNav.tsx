import { Link, useLocation, useSearchParams } from 'react-router'

import { usePatients } from '@/api/patients'
import { PATIENT_STATUSES, type PatientStatus } from '@/api/types'
import { STATUS_DOT_COLORS } from '@/components/patients/StatusBadge'
import { STATUS_LABELS } from '@/lib/format'
import { cn } from '@/lib/utils'

type ConditionLinkProps = {
  to: string
  label: string
  count: number | undefined
  active: boolean
  dotColor?: string
  onNavigate?: () => void
}

function ConditionLink({ to, label, count, active, dotColor, onNavigate }: ConditionLinkProps) {
  return (
    <Link
      to={to}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors',
        active
          ? 'bg-accent text-accent-foreground font-medium'
          : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
      )}
    >
      {dotColor ? (
        <span className={cn('size-2 rounded-full', dotColor)} aria-hidden />
      ) : (
        <span className="size-2" aria-hidden />
      )}
      <span className="flex-1">{label}</span>
      {/* Counts line up in a column, so equal-width digits read better here. */}
      <span className="text-xs tabular-nums">{count ?? ''}</span>
    </Link>
  )
}

/** One condition's shortcut. Shares its count query with the matching dashboard tile. */
function ConditionItem({
  status,
  active,
  onNavigate,
}: {
  status: PatientStatus
  active: boolean
  onNavigate?: () => void
}) {
  const { data } = usePatients({ status, page_size: 1 })
  return (
    <ConditionLink
      to={`/patients?status=${status}`}
      label={STATUS_LABELS[status]}
      count={data?.total}
      active={active}
      dotColor={STATUS_DOT_COLORS[status]}
      onNavigate={onNavigate}
    />
  )
}

/**
 * Shortcuts to the patient list filtered by condition, with counts, most serious first.
 * The current filter is highlighted while the list shows it.
 */
export function ConditionNav({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname } = useLocation()
  const [searchParams] = useSearchParams()
  const onList = pathname === '/patients'
  const activeStatus = onList ? searchParams.get('status') : null
  const all = usePatients({ page_size: 1 })

  return (
    <nav aria-labelledby="condition-nav-heading" className="space-y-1 px-3">
      <h2
        id="condition-nav-heading"
        className="text-muted-foreground px-3 pb-1 text-xs font-medium"
      >
        Patients by condition
      </h2>
      <ul className="space-y-0.5">
        <li>
          <ConditionLink
            to="/patients"
            label="All patients"
            count={all.data?.total}
            active={onList && !activeStatus}
            onNavigate={onNavigate}
          />
        </li>
        {PATIENT_STATUSES.map((status) => (
          <li key={status}>
            <ConditionItem
              status={status}
              active={activeStatus === status}
              onNavigate={onNavigate}
            />
          </li>
        ))}
      </ul>
    </nav>
  )
}
