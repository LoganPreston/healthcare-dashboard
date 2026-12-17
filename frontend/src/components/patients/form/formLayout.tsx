import type { ReactNode } from 'react'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'

type FieldProps = {
  id: string
  label: string
  error?: string
  optional?: boolean
  className?: string
  children: ReactNode
}

/** A label, its input, and the input's error message, linked for screen readers. */
export function Field({ id, label, error, optional, className, children }: FieldProps) {
  return (
    <div className={className}>
      <div className="space-y-1.5">
        <Label htmlFor={id}>
          {label}
          {optional && <span className="text-muted-foreground font-normal">(optional)</span>}
        </Label>
        {children}
        {error && (
          <p id={`${id}-error`} className="text-destructive text-sm">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}

/** aria props that tie an input to its Field's error message. */
export const describe = (id: string, error?: string) => ({
  'aria-invalid': Boolean(error),
  'aria-describedby': error ? `${id}-error` : undefined,
})

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-6">{children}</CardContent>
    </Card>
  )
}
