import { zodResolver } from '@hookform/resolvers/zod'
import type { ReactNode } from 'react'
import { Controller, useForm, type UseFormSetError } from 'react-hook-form'
import { Link } from 'react-router'

import { BLOOD_TYPES, PATIENT_STATUSES } from '@/api/types'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { COMMON_CONDITIONS, US_STATES } from '@/lib/clinicalTerms'
import { STATUS_LABELS } from '@/lib/format'

import { patientFormSchema, todayIso, type PatientFormValues } from './patientFormSchema'
import { TagInput } from './TagInput'

// Radix Select can't use '' as an item value, so "none" stands in for an empty choice.
const NONE = 'none'

type FieldProps = {
  id: string
  label: string
  error?: string
  optional?: boolean
  className?: string
  children: ReactNode
}

/** A label, its input, and the input's error message, linked for screen readers. */
function Field({ id, label, error, optional, className, children }: FieldProps) {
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
const describe = (id: string, error?: string) => ({
  'aria-invalid': Boolean(error),
  'aria-describedby': error ? `${id}-error` : undefined,
})

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-6">{children}</CardContent>
    </Card>
  )
}

type PatientFormProps = {
  defaultValues: PatientFormValues
  /** Called with valid values. Use setError to show the server's errors on the form. */
  onSubmit: (values: PatientFormValues, setError: UseFormSetError<PatientFormValues>) => void
  isSubmitting: boolean
  submitLabel: string
  cancelTo: string
}

export function PatientForm({
  defaultValues,
  onSubmit,
  isSubmitting,
  submitLabel,
  cancelTo,
}: PatientFormProps) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<PatientFormValues>({ resolver: zodResolver(patientFormSchema), defaultValues })

  const submit = handleSubmit((values) => onSubmit(values, setError))
  const today = todayIso()
  // An existing patient might have a state outside the list. Keep it selectable.
  const stateCodes = Object.keys(US_STATES)
  if (defaultValues.state && !stateCodes.includes(defaultValues.state)) {
    stateCodes.push(defaultValues.state)
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-6" noValidate>
      <Section title="Personal">
        <Field
          id="first_name"
          label="First name"
          error={errors.first_name?.message}
          className="sm:col-span-2"
        >
          <Input
            id="first_name"
            autoComplete="off"
            {...describe('first_name', errors.first_name?.message)}
            {...register('first_name')}
          />
        </Field>
        <Field
          id="middle_name"
          label="Middle name"
          optional
          error={errors.middle_name?.message}
          className="sm:col-span-2"
        >
          <Input
            id="middle_name"
            autoComplete="off"
            {...describe('middle_name', errors.middle_name?.message)}
            {...register('middle_name')}
          />
        </Field>
        <Field
          id="last_name"
          label="Last name"
          error={errors.last_name?.message}
          className="sm:col-span-2"
        >
          <Input
            id="last_name"
            autoComplete="off"
            {...describe('last_name', errors.last_name?.message)}
            {...register('last_name')}
          />
        </Field>
        <Field
          id="date_of_birth"
          label="Date of birth"
          error={errors.date_of_birth?.message}
          className="sm:col-span-2"
        >
          <Input
            id="date_of_birth"
            type="date"
            max={today}
            {...describe('date_of_birth', errors.date_of_birth?.message)}
            {...register('date_of_birth')}
          />
        </Field>
      </Section>

      <Section title="Contact">
        <Field
          id="phone"
          label="Phone"
          optional
          error={errors.phone?.message}
          className="sm:col-span-3"
        >
          <Input
            id="phone"
            type="tel"
            autoComplete="off"
            placeholder="(555) 555-0100"
            {...describe('phone', errors.phone?.message)}
            {...register('phone')}
          />
        </Field>
        <Field
          id="email"
          label="Email"
          optional
          error={errors.email?.message}
          className="sm:col-span-3"
        >
          <Input
            id="email"
            type="email"
            autoComplete="off"
            {...describe('email', errors.email?.message)}
            {...register('email')}
          />
        </Field>
        <Field
          id="address_line1"
          label="Address"
          optional
          error={errors.address_line1?.message}
          className="sm:col-span-6"
        >
          <Input
            id="address_line1"
            autoComplete="off"
            {...describe('address_line1', errors.address_line1?.message)}
            {...register('address_line1')}
          />
        </Field>
        <Field
          id="address_line2"
          label="Apartment, suite, or unit"
          optional
          error={errors.address_line2?.message}
          className="sm:col-span-6"
        >
          <Input
            id="address_line2"
            autoComplete="off"
            {...describe('address_line2', errors.address_line2?.message)}
            {...register('address_line2')}
          />
        </Field>
        <Field
          id="city"
          label="City"
          optional
          error={errors.city?.message}
          className="sm:col-span-3"
        >
          <Input
            id="city"
            autoComplete="off"
            {...describe('city', errors.city?.message)}
            {...register('city')}
          />
        </Field>
        <Field
          id="state"
          label="State"
          optional
          error={errors.state?.message}
          className="sm:col-span-2"
        >
          <Controller
            control={control}
            name="state"
            render={({ field }) => (
              <Select
                value={field.value || NONE}
                onValueChange={(value) => field.onChange(value === NONE ? '' : value)}
              >
                <SelectTrigger
                  id="state"
                  className="w-full"
                  {...describe('state', errors.state?.message)}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Not set</SelectItem>
                  {stateCodes.map((code) => (
                    <SelectItem key={code} value={code}>
                      {US_STATES[code] ?? code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
        <Field
          id="postal_code"
          label="ZIP code"
          optional
          error={errors.postal_code?.message}
          className="sm:col-span-1"
        >
          <Input
            id="postal_code"
            autoComplete="off"
            inputMode="numeric"
            {...describe('postal_code', errors.postal_code?.message)}
            {...register('postal_code')}
          />
        </Field>
      </Section>

      <Section title="Medical">
        <Field id="status" label="Status" error={errors.status?.message} className="sm:col-span-2">
          <Controller
            control={control}
            name="status"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="status" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PATIENT_STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {STATUS_LABELS[status]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
        <Field
          id="blood_type"
          label="Blood type"
          optional
          error={errors.blood_type?.message}
          className="sm:col-span-2"
        >
          <Controller
            control={control}
            name="blood_type"
            render={({ field }) => (
              <Select
                value={field.value || NONE}
                onValueChange={(value) => field.onChange(value === NONE ? '' : value)}
              >
                <SelectTrigger id="blood_type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Unknown</SelectItem>
                  {BLOOD_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
        <Field
          id="last_visit_date"
          label="Last visit"
          optional
          error={errors.last_visit_date?.message}
          className="sm:col-span-2"
        >
          <Input
            id="last_visit_date"
            type="date"
            max={today}
            {...describe('last_visit_date', errors.last_visit_date?.message)}
            {...register('last_visit_date')}
          />
        </Field>
        <Field
          id="conditions"
          label="Conditions"
          optional
          error={errors.conditions?.message}
          className="sm:col-span-6"
        >
          <Controller
            control={control}
            name="conditions"
            render={({ field }) => (
              <TagInput
                id="conditions"
                value={field.value}
                onChange={field.onChange}
                suggestions={COMMON_CONDITIONS}
                placeholder="Type a condition and press Enter"
                {...describe('conditions', errors.conditions?.message)}
              />
            )}
          />
        </Field>
      </Section>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
        {errors.root && (
          <p className="text-destructive text-sm sm:mr-auto" role="alert">
            {errors.root.message}
          </p>
        )}
        <Button variant="outline" asChild>
          <Link to={cancelTo}>Cancel</Link>
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving' : submitLabel}
        </Button>
      </div>
    </form>
  )
}
