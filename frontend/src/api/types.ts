/**
 * API types, written by hand to mirror the Pydantic models in app/models.py.
 * When a backend model changes, update the matching type here.
 *
 * Dates arrive as ISO 8601 strings: `date` fields as '2026-04-04', `datetime`
 * fields as '2026-12-05T20:41:00Z'. Parse them only where you format them.
 */

export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const
export type BloodType = (typeof BLOOD_TYPES)[number]

/**
 * The patient's condition, on the scale hospitals use for condition reports, most serious first.
 * Undetermined means not yet assessed, and is the default for a new patient.
 */
export const PATIENT_STATUSES = ['critical', 'serious', 'fair', 'good', 'undetermined'] as const
export type PatientStatus = (typeof PATIENT_STATUSES)[number]

export type AllergyCriticality = 'low' | 'high' | 'unable_to_assess'
export type ReactionSeverity = 'mild' | 'moderate' | 'severe'

/** Sort keys for GET /patients. A leading '-' sorts descending. 'status' puts critical first. */
export const PATIENT_SORTS = [
  'name',
  '-name',
  'age',
  '-age',
  'last_visit',
  '-last_visit',
  'status',
  '-status',
] as const
export type PatientSort = (typeof PATIENT_SORTS)[number]

export type AllergyReaction = {
  description: string
  severity: ReactionSeverity | null
}

export type Allergy = {
  allergen: string
  criticality: AllergyCriticality | null
  /** Null only on input: the server fills it in for new allergies. */
  recorded_at: string | null
  reactions: AllergyReaction[]
}

/** Fields a client can set. The request body for POST and PUT /patients. */
export type PatientDetails = {
  first_name: string
  middle_name: string | null
  last_name: string
  date_of_birth: string
  email: string | null
  /** E.164, like '+18005550100'. The API accepts common US formats on input. */
  phone: string | null
  address_line1: string | null
  address_line2: string | null
  city: string | null
  state: string | null
  postal_code: string | null
  blood_type: BloodType | null
  allergies: Allergy[]
  /** Null means never reviewed. A date with no allergies means no known allergies. */
  allergies_reviewed_at: string | null
  conditions: string[]
  status: PatientStatus
  last_visit_date: string | null
}

/** A patient as the API returns it. */
export type Patient = PatientDetails & {
  id: string
  /** Computed by the server from date_of_birth. */
  age: number
  created_at: string
  updated_at: string
}

/** One page of a paginated list. */
export type Page<T> = {
  items: T[]
  total: number
  page: number
  page_size: number
}

export type PatientListParams = {
  page?: number
  page_size?: number
  search?: string
  status?: PatientStatus
  sort?: PatientSort
}

/** The request body for POST /patients/{patient_id}/notes. */
export type PatientNoteDetails = {
  /** When the observation happened. Must include a timezone. */
  recorded_at: string
  text: string
}

export type PatientNote = PatientNoteDetails & {
  id: string
  patient_id: string
  created_at: string
}

export type PatientSummary = {
  patient_id: string
  name: string
  age: number
  blood_type: BloodType | null
  conditions: string[]
  allergies: Allergy[]
  allergies_reviewed_at: string | null
  summary: string
  note_count: number
  generated_at: string
}
