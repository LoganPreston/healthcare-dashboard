import { PlusIcon, Trash2Icon, XIcon } from 'lucide-react'
import { Controller, useFieldArray, useFormContext } from 'react-hook-form'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { COMMON_ALLERGENS, COMMON_REACTIONS } from '@/lib/clinicalTerms'
import { formatDateTime } from '@/lib/format'

import { describe } from './formLayout'
import { emptyAllergy, type PatientFormValues } from './patientFormSchema'

const NONE = 'none'
const ALLERGEN_SUGGESTIONS = 'allergen-suggestions'
const REACTION_SUGGESTIONS = 'reaction-suggestions'

/** One allergy's reactions: a description and severity per row. */
function ReactionFields({ allergyIndex }: { allergyIndex: number }) {
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<PatientFormValues>()
  const { fields, append, remove } = useFieldArray({
    control,
    name: `allergies.${allergyIndex}.reactions`,
  })
  const reactionErrors = errors.allergies?.[allergyIndex]?.reactions

  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-medium">Reactions</legend>
      {fields.map((field, index) => {
        const id = `allergies-${allergyIndex}-reactions-${index}`
        const error = reactionErrors?.[index]?.description?.message
        return (
          <div key={field.id} className="space-y-1">
            <div className="flex gap-2">
              <Input
                id={`${id}-description`}
                list={REACTION_SUGGESTIONS}
                placeholder="Reaction, like hives"
                aria-label={`Reaction ${index + 1}`}
                {...describe(`${id}-description`, error)}
                {...register(`allergies.${allergyIndex}.reactions.${index}.description`)}
              />
              <Controller
                control={control}
                name={`allergies.${allergyIndex}.reactions.${index}.severity`}
                render={({ field: severity }) => (
                  <Select
                    value={severity.value || NONE}
                    onValueChange={(value) => severity.onChange(value === NONE ? '' : value)}
                  >
                    <SelectTrigger
                      className="w-36 shrink-0"
                      aria-label={`Reaction ${index + 1} severity`}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>Severity unknown</SelectItem>
                      <SelectItem value="mild">Mild</SelectItem>
                      <SelectItem value="moderate">Moderate</SelectItem>
                      <SelectItem value="severe">Severe</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0"
                aria-label={`Remove reaction ${index + 1}`}
                onClick={() => remove(index)}
              >
                <XIcon aria-hidden />
              </Button>
            </div>
            {error && (
              <p id={`${id}-description-error`} className="text-destructive text-sm">
                {error}
              </p>
            )}
          </div>
        )
      })}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() =>
          append(
            { description: '', severity: '' },
            { focusName: `allergies.${allergyIndex}.reactions.${fields.length}.description` },
          )
        }
      >
        <PlusIcon aria-hidden />
        Add reaction
      </Button>
    </fieldset>
  )
}

/** The allergy editor: allergies with their reactions, and the "reviewed" checkbox. */
export function AllergyFields({ lastReviewedAt }: { lastReviewedAt: string | null }) {
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<PatientFormValues>()
  const { fields, append, remove } = useFieldArray({ control, name: 'allergies' })
  // The server's duplicate check reports on the whole list, not one allergen.
  const listError = errors.allergies?.message ?? errors.allergies?.root?.message

  return (
    <div className="space-y-4 sm:col-span-6">
      {fields.length === 0 && <p className="text-muted-foreground text-sm">No allergies listed.</p>}

      {fields.map((field, index) => {
        const id = `allergies-${index}`
        const allergenError = errors.allergies?.[index]?.allergen?.message
        return (
          <fieldset key={field.id} className="space-y-4 rounded-lg border p-4">
            <legend className="sr-only">Allergy {index + 1}</legend>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <div className="flex-1 space-y-1.5">
                <Label htmlFor={`${id}-allergen`}>Allergen</Label>
                <Input
                  id={`${id}-allergen`}
                  list={ALLERGEN_SUGGESTIONS}
                  placeholder="Like penicillin or peanuts"
                  {...describe(`${id}-allergen`, allergenError)}
                  {...register(`allergies.${index}.allergen`)}
                />
                {allergenError && (
                  <p id={`${id}-allergen-error`} className="text-destructive text-sm">
                    {allergenError}
                  </p>
                )}
              </div>
              <div className="space-y-1.5 sm:w-48">
                <Label htmlFor={`${id}-criticality`}>Risk</Label>
                <Controller
                  control={control}
                  name={`allergies.${index}.criticality`}
                  render={({ field: criticality }) => (
                    <Select
                      value={criticality.value || NONE}
                      onValueChange={(value) => criticality.onChange(value === NONE ? '' : value)}
                    >
                      <SelectTrigger id={`${id}-criticality`} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>Not recorded</SelectItem>
                        <SelectItem value="low">Low risk</SelectItem>
                        <SelectItem value="high">High risk</SelectItem>
                        <SelectItem value="unable_to_assess">Unable to assess</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                className="self-end sm:mt-6 sm:self-start"
                onClick={() => remove(index)}
              >
                <Trash2Icon aria-hidden />
                Remove allergy
              </Button>
            </div>
            <ReactionFields allergyIndex={index} />
          </fieldset>
        )
      })}

      {listError && (
        <p className="text-destructive text-sm" role="alert">
          {listError}
        </p>
      )}

      <Button
        type="button"
        variant="outline"
        onClick={() => append(emptyAllergy(), { focusName: `allergies.${fields.length}.allergen` })}
      >
        <PlusIcon aria-hidden />
        Add allergy
      </Button>

      <div className="bg-muted/50 flex items-start gap-3 rounded-lg p-4">
        <Controller
          control={control}
          name="mark_allergies_reviewed"
          render={({ field }) => (
            <Checkbox
              id="mark_allergies_reviewed"
              className="mt-0.5"
              checked={field.value}
              onCheckedChange={(checked) => field.onChange(checked === true)}
              aria-describedby="mark_allergies_reviewed-hint"
            />
          )}
        />
        <div className="space-y-1">
          <Label htmlFor="mark_allergies_reviewed">Allergies reviewed with the patient</Label>
          <p id="mark_allergies_reviewed-hint" className="text-muted-foreground text-sm">
            Records today as the review date when you save.{' '}
            {lastReviewedAt
              ? `Last reviewed ${formatDateTime(lastReviewedAt)}.`
              : 'Allergies have never been reviewed.'}
          </p>
        </div>
      </div>

      {/* Shared suggestion lists for every allergen and reaction input. */}
      <datalist id={ALLERGEN_SUGGESTIONS}>
        {COMMON_ALLERGENS.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
      <datalist id={REACTION_SUGGESTIONS}>
        {COMMON_REACTIONS.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
    </div>
  )
}
