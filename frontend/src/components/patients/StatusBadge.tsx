import type { PatientStatus } from '@/api/types'
import { Badge } from '@/components/ui/badge'
import { STATUS_LABELS } from '@/lib/format'
import { cn } from '@/lib/utils'

export const STATUS_DOT_COLORS: Record<PatientStatus, string> = {
  critical: 'bg-red-600',
  serious: 'bg-orange-500',
  fair: 'bg-amber-400',
  good: 'bg-emerald-500',
  undetermined: 'bg-muted-foreground/50',
}

/** The condition as a label with a colored dot. The text carries the meaning; color only helps scanning. */
export function StatusBadge({ status }: { status: PatientStatus }) {
  return (
    <Badge variant="outline" className="gap-1.5 font-normal">
      <span className={cn('size-1.5 rounded-full', STATUS_DOT_COLORS[status])} aria-hidden />
      {STATUS_LABELS[status]}
    </Badge>
  )
}
