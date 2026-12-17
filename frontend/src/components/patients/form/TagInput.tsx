import { XIcon } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'

import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'

type TagInputProps = {
  id: string
  value: string[]
  onChange: (value: string[]) => void
  /** Offered by the browser as the user types. Matching one, in any case, uses its casing. */
  suggestions: readonly string[]
  placeholder?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

/** A list of short text values. Enter or a comma adds one; Backspace in an empty box removes the last. */
export function TagInput({
  id,
  value,
  onChange,
  suggestions,
  placeholder,
  ...aria
}: TagInputProps) {
  const [draft, setDraft] = useState('')
  const listId = `${id}-suggestions`

  function add() {
    const text = draft.trim()
    setDraft('')
    if (!text) return
    const lower = text.toLowerCase()
    if (value.some((tag) => tag.toLowerCase() === lower)) return
    const suggested = suggestions.find((option) => option.toLowerCase() === lower)
    onChange([...value, suggested ?? text])
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',') {
      // Enter would otherwise submit the whole form.
      event.preventDefault()
      add()
    } else if (event.key === 'Backspace' && draft === '' && value.length > 0) {
      onChange(value.slice(0, -1))
    }
  }

  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Added">
          {value.map((tag) => (
            <li key={tag}>
              <Badge variant="secondary" className="gap-1 pr-1">
                {tag}
                <button
                  type="button"
                  className="hover:bg-background rounded-sm p-0.5"
                  aria-label={`Remove ${tag}`}
                  onClick={() => onChange(value.filter((item) => item !== tag))}
                >
                  <XIcon className="size-3" aria-hidden />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <Input
        id={id}
        list={listId}
        value={draft}
        placeholder={placeholder}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        // Keep a typed value the user didn't confirm with Enter.
        onBlur={add}
        {...aria}
      />
      <datalist id={listId}>
        {suggestions
          .filter((option) => !value.some((tag) => tag.toLowerCase() === option.toLowerCase()))
          .map((option) => (
            <option key={option} value={option} />
          ))}
      </datalist>
    </div>
  )
}
