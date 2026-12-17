import { TriangleAlertIcon } from 'lucide-react'

import type { AllergyCriticality, Patient, ReactionSeverity } from '@/api/types'
import { Badge } from '@/components/ui/badge'
import { formatDate, formatDateTime } from '@/lib/format'

const CRITICALITY_LABELS: Record<AllergyCriticality, string> = {
  high: 'High risk',
  low: 'Low risk',
  unable_to_assess: 'Risk not assessed',
}

const SEVERITY_LABELS: Record<ReactionSeverity, string> = {
  mild: 'mild',
  moderate: 'moderate',
  severe: 'severe',
}

type AllergyListProps = Pick<Patient, 'allergies' | 'allergies_reviewed_at'>

/**
 * Shows allergies with their reactions. Distinguishes "never reviewed" from "reviewed,
 * no known allergies", since an empty list alone can't tell a clinician which it is.
 * Allergies entered without a review still show, under a warning.
 */
export function AllergyList({ allergies, allergies_reviewed_at: reviewedAt }: AllergyListProps) {
  // Never reviewed: warn, but still list any allergies someone has entered.
  const reviewed =
    reviewedAt === null ? (
      <p className="flex items-center gap-2 text-sm text-amber-700 dark:text-amber-400">
        <TriangleAlertIcon className="size-4 shrink-0" aria-hidden />
        Allergies haven't been reviewed with the patient.
      </p>
    ) : (
      <p className="text-muted-foreground text-xs">Reviewed {formatDateTime(reviewedAt)}</p>
    )

  if (allergies.length === 0) {
    return reviewedAt === null ? (
      reviewed
    ) : (
      <div className="space-y-1">
        <p className="text-sm font-medium">No known allergies</p>
        {reviewed}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <ul className="space-y-3">
        {allergies.map((allergy) => (
          // Allergens are unique per patient, so the name works as a key.
          <li key={allergy.allergen} className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{allergy.allergen}</span>
              {allergy.criticality && (
                <Badge variant={allergy.criticality === 'high' ? 'destructive' : 'secondary'}>
                  {CRITICALITY_LABELS[allergy.criticality]}
                </Badge>
              )}
            </div>
            {allergy.reactions.length > 0 && (
              <p className="text-muted-foreground text-sm">
                {allergy.reactions
                  .map((reaction) =>
                    reaction.severity
                      ? `${reaction.description} (${SEVERITY_LABELS[reaction.severity]})`
                      : reaction.description,
                  )
                  .join(', ')}
              </p>
            )}
            {allergy.recorded_at && (
              <p className="text-muted-foreground text-xs">
                Recorded {formatDate(allergy.recorded_at.slice(0, 10))}
              </p>
            )}
          </li>
        ))}
      </ul>
      {reviewed}
    </div>
  )
}
