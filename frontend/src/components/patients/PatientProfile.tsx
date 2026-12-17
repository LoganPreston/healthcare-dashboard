import type { ReactNode } from 'react'

import type { Patient } from '@/api/types'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDate, formatPhone, fullName } from '@/lib/format'

import { AllergyList } from './AllergyList'
import { StatusBadge } from './StatusBadge'

/** A label and value pair. Renders a muted "Not recorded" when the value is empty. */
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-sm">
        {children ?? <span className="text-muted-foreground">Not recorded</span>}
      </dd>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

export function PatientProfile({ patient }: { patient: Patient }) {
  const cityLine = [patient.city, [patient.state, patient.postal_code].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(', ')
  const addressLines = [patient.address_line1, patient.address_line2, cityLine].filter(Boolean)

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{fullName(patient)}</h1>
          <StatusBadge status={patient.status} />
        </div>
        <p className="text-muted-foreground">
          {patient.age} years old · Born {formatDate(patient.date_of_birth)}
          {patient.blood_type && ` · Blood type ${patient.blood_type}`}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Allergies">
          <AllergyList
            allergies={patient.allergies}
            allergies_reviewed_at={patient.allergies_reviewed_at}
          />
        </Section>

        <Section title="Medical">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Field label="Conditions">
              {patient.conditions.length > 0 ? (
                <span className="flex flex-wrap gap-1">
                  {patient.conditions.map((condition) => (
                    <Badge key={condition} variant="secondary">
                      {condition}
                    </Badge>
                  ))}
                </span>
              ) : (
                'None recorded'
              )}
            </Field>
            <Field label="Blood type">{patient.blood_type}</Field>
            <Field label="Last visit">
              {patient.last_visit_date ? formatDate(patient.last_visit_date) : 'No visits yet'}
            </Field>
          </dl>
        </Section>

        <Section title="Contact">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Field label="Phone">
              {patient.phone && (
                <a href={`tel:${patient.phone}`} className="hover:underline">
                  {formatPhone(patient.phone)}
                </a>
              )}
            </Field>
            <Field label="Email">
              {patient.email && (
                <a href={`mailto:${patient.email}`} className="break-all hover:underline">
                  {patient.email}
                </a>
              )}
            </Field>
            <Field label="Address">
              {addressLines.length > 0 && (
                <address className="not-italic">
                  {addressLines.map((line) => (
                    <span key={line} className="block">
                      {line}
                    </span>
                  ))}
                </address>
              )}
            </Field>
          </dl>
        </Section>
      </div>
    </div>
  )
}
