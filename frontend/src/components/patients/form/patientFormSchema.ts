import { z } from 'zod'

import {
  BLOOD_TYPES,
  PATIENT_STATUSES,
  type Allergy,
  type Patient,
  type PatientDetails,
} from '@/api/types'
import { formatPhone } from '@/lib/format'

/**
 * The patient form's validation, mirroring PatientDetails in app/models.py so most mistakes
 * are caught before a request. The server validates again; its errors show on the same fields.
 *
 * Form values are strings while editing ('' for empty). toPatientDetails converts them
 * to the API's shape, with null for empty fields, when the form is submitted.
 */

const MAX_AGE_YEARS = 130
// Same rules as the server: US numbers only, area code and exchange can't start with 0 or 1.
const PHONE_CHARACTERS = /^[\d\s().+-]*$/
const US_PHONE_DIGITS = /^1?[2-9]\d{2}[2-9]\d{2}\d{4}$/

/** Today as 'YYYY-MM-DD' in local time, to compare with date inputs as plain strings. */
export function todayIso(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

const optionalText = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer`)

const requiredName = (label: string) =>
  z.string().trim().min(1, `Enter a ${label}`).max(100, 'Use 100 characters or fewer')

export const patientFormSchema = z.object({
  first_name: requiredName('first name'),
  middle_name: optionalText(100),
  last_name: requiredName('last name'),
  date_of_birth: z
    .string()
    .min(1, 'Enter a date of birth')
    .refine((value) => value <= todayIso(), "Date of birth can't be in the future")
    .refine(
      (value) => Number(value.slice(0, 4)) >= new Date().getFullYear() - MAX_AGE_YEARS,
      `Date of birth can't be more than ${MAX_AGE_YEARS} years ago`,
    ),

  phone: z
    .string()
    .trim()
    .refine((value) => PHONE_CHARACTERS.test(value), 'Use only digits, spaces, and ( ) . - +')
    .refine(
      (value) => value === '' || US_PHONE_DIGITS.test(value.replace(/\D/g, '')),
      'Enter a 10-digit US phone number, like (555) 555-0100',
    ),
  email: z
    .string()
    .trim()
    .refine((value) => value === '' || z.email().safeParse(value).success, 'Enter a valid email'),
  address_line1: optionalText(200),
  address_line2: optionalText(200),
  city: optionalText(100),
  state: z.string(),
  postal_code: optionalText(20),

  status: z.enum(PATIENT_STATUSES),
  blood_type: z.enum(['', ...BLOOD_TYPES]),
  last_visit_date: z
    .string()
    .refine((value) => value === '' || value <= todayIso(), "Last visit can't be in the future"),
  conditions: z.array(z.string()),

  allergies: z
    .array(
      z.object({
        allergen: z
          .string()
          .trim()
          .min(1, 'Enter the allergen')
          .max(200, 'Use 200 characters or fewer'),
        criticality: z.enum(['', 'low', 'high', 'unable_to_assess']),
        // Not shown. Carries an existing allergy's date through the save; '' for new ones.
        recorded_at: z.string(),
        reactions: z.array(
          z.object({
            description: z
              .string()
              .trim()
              .min(1, 'Describe the reaction')
              .max(200, 'Use 200 characters or fewer'),
            severity: z.enum(['', 'mild', 'moderate', 'severe']),
          }),
        ),
      }),
    )
    .superRefine((allergies, ctx) => {
      // Same rule as the server, but the message goes on the repeated allergen itself.
      const seen = new Set<string>()
      allergies.forEach((allergy, index) => {
        const key = allergy.allergen.trim().toLowerCase()
        if (key && seen.has(key)) {
          ctx.addIssue({
            code: 'custom',
            path: [index, 'allergen'],
            message: `${allergy.allergen.trim()} is listed more than once`,
          })
        }
        seen.add(key)
      })
    }),
  /** Checked: save now as the allergy review date. Unchecked: keep the existing date. */
  mark_allergies_reviewed: z.boolean(),
})

export type PatientFormValues = z.infer<typeof patientFormSchema>

export type AllergyFormValues = PatientFormValues['allergies'][number]

/** Every field the server might report an error on, for showApiErrors. */
export const PATIENT_FORM_FIELDS = Object.keys(
  patientFormSchema.shape,
) as (keyof PatientFormValues)[]

export const emptyAllergy = (): AllergyFormValues => ({
  allergen: '',
  criticality: '',
  recorded_at: '',
  reactions: [],
})

const allergyToForm = (allergy: Allergy): AllergyFormValues => ({
  allergen: allergy.allergen,
  criticality: allergy.criticality ?? '',
  recorded_at: allergy.recorded_at ?? '',
  reactions: allergy.reactions.map((reaction) => ({
    description: reaction.description,
    severity: reaction.severity ?? '',
  })),
})

const allergyFromForm = (allergy: AllergyFormValues): Allergy => ({
  allergen: allergy.allergen,
  criticality: allergy.criticality === '' ? null : allergy.criticality,
  // null asks the server to record it now.
  recorded_at: allergy.recorded_at === '' ? null : allergy.recorded_at,
  reactions: allergy.reactions.map((reaction) => ({
    description: reaction.description,
    severity: reaction.severity === '' ? null : reaction.severity,
  })),
})

/** Starting values: blank for a new patient, or the patient's current details for an edit. */
export function toFormValues(patient?: Patient): PatientFormValues {
  return {
    first_name: patient?.first_name ?? '',
    middle_name: patient?.middle_name ?? '',
    last_name: patient?.last_name ?? '',
    date_of_birth: patient?.date_of_birth ?? '',
    // Shown as (800) 555-0100. The server accepts that format and stores +18005550100.
    phone: patient?.phone ? formatPhone(patient.phone) : '',
    email: patient?.email ?? '',
    address_line1: patient?.address_line1 ?? '',
    address_line2: patient?.address_line2 ?? '',
    city: patient?.city ?? '',
    state: patient?.state ?? '',
    postal_code: patient?.postal_code ?? '',
    // Not assessed yet, until someone sets it.
    status: patient?.status ?? 'undetermined',
    blood_type: patient?.blood_type ?? '',
    last_visit_date: patient?.last_visit_date ?? '',
    conditions: patient?.conditions ?? [],
    allergies: patient?.allergies.map(allergyToForm) ?? [],
    mark_allergies_reviewed: false,
  }
}

const orNull = (value: string) => (value === '' ? null : value)

/**
 * Builds the request body. The review date only changes when the box is checked, so editing
 * a phone number doesn't count as an allergy review.
 */
export function toPatientDetails(values: PatientFormValues, original?: Patient): PatientDetails {
  return {
    first_name: values.first_name,
    middle_name: orNull(values.middle_name),
    last_name: values.last_name,
    date_of_birth: values.date_of_birth,
    phone: orNull(values.phone),
    email: orNull(values.email),
    address_line1: orNull(values.address_line1),
    address_line2: orNull(values.address_line2),
    city: orNull(values.city),
    state: orNull(values.state),
    postal_code: orNull(values.postal_code),
    status: values.status,
    blood_type: values.blood_type === '' ? null : values.blood_type,
    last_visit_date: orNull(values.last_visit_date),
    conditions: values.conditions,
    allergies: values.allergies.map(allergyFromForm),
    allergies_reviewed_at: values.mark_allergies_reviewed
      ? new Date().toISOString()
      : (original?.allergies_reviewed_at ?? null),
  }
}
