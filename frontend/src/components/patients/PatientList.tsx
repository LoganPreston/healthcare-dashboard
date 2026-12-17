import { LoaderCircleIcon, SearchIcon } from 'lucide-react'

import { usePatients } from '@/api/patients'
import { PATIENT_STATUSES, type PatientSort, type PatientStatus } from '@/api/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { STATUS_LABELS } from '@/lib/format'
import { cn } from '@/lib/utils'

import { PatientCardList } from './PatientCardList'
import { PatientTable } from './PatientTable'
import { usePatientListParams } from './usePatientListParams'

const PAGE_SIZE = 20
const SEARCH_DELAY_MS = 300
const ALL_STATUSES = 'all' // Radix Select can't use '' as an item value.

// Narrow screens hide the table headers, so sorting moves into a dropdown.
const SORT_OPTIONS: { value: PatientSort; label: string }[] = [
  { value: 'name', label: 'Name, A to Z' },
  { value: '-name', label: 'Name, Z to A' },
  { value: 'age', label: 'Youngest first' },
  { value: '-age', label: 'Oldest first' },
  { value: '-last_visit', label: 'Most recent visit' },
  { value: 'last_visit', label: 'Least recent visit' },
  { value: 'status', label: 'Most serious first' },
  { value: '-status', label: 'Least serious first' },
]

export function PatientList() {
  const { state, update } = usePatientListParams()

  // The input updates the URL on every keystroke, but the query waits until typing pauses.
  // Earlier results stay on screen meanwhile, so typing never blocks on the network.
  const search = useDebouncedValue(state.search.trim(), SEARCH_DELAY_MS)
  const { data, isPending, isError, error, isFetching, isPlaceholderData, refetch } = usePatients({
    page: state.page,
    page_size: PAGE_SIZE,
    search: search || undefined,
    status: state.status,
    sort: state.sort,
  })

  const hasFilters = Boolean(state.search || state.status)

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-sm">
          <SearchIcon
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
            aria-hidden
          />
          <Input
            type="search"
            placeholder="Search by name or email"
            aria-label="Search patients"
            className="pl-8"
            value={state.search}
            onChange={(event) => update({ search: event.target.value }, { replace: true })}
          />
        </div>
        <div className="flex gap-2">
          <Select
            value={state.status ?? ALL_STATUSES}
            onValueChange={(value) =>
              update({ status: value === ALL_STATUSES ? undefined : (value as PatientStatus) })
            }
          >
            <SelectTrigger className="w-full sm:w-40" aria-label="Filter by condition">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_STATUSES}>All conditions</SelectItem>
              {PATIENT_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {STATUS_LABELS[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={state.sort}
            onValueChange={(value) => update({ sort: value as PatientSort })}
          >
            <SelectTrigger className="w-full md:hidden" aria-label="Sort patients">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <span
          className="text-muted-foreground flex items-center gap-1.5 text-sm sm:ml-auto"
          role="status"
          aria-live="polite"
        >
          {isFetching && !isPending && (
            <>
              <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
              Loading
            </>
          )}
        </span>
      </div>

      {isPending ? (
        <ListSkeleton />
      ) : isError ? (
        <Message
          title="Couldn't load patients"
          detail={error.message}
          action={<Button onClick={() => void refetch()}>Try again</Button>}
        />
      ) : data.items.length === 0 ? (
        data.total > 0 ? (
          <Message
            title="This page is past the end of the list"
            action={<Button onClick={() => update({ page: 1 })}>Go to the first page</Button>}
          />
        ) : hasFilters ? (
          <Message
            title="No patients match your search"
            action={
              <Button variant="outline" onClick={() => update({ search: '', status: undefined })}>
                Clear search and filters
              </Button>
            }
          />
        ) : (
          <Message title="No patients yet" />
        )
      ) : (
        <>
          {/* Fade the old page while the new one loads, so it's clear the rows are about to change. */}
          <div
            className={cn('transition-opacity', isPlaceholderData && 'opacity-60')}
            aria-busy={isPlaceholderData}
          >
            <div className="hidden md:block">
              <PatientTable
                patients={data.items}
                sort={state.sort}
                onSortChange={(sort) => update({ sort })}
              />
            </div>
            <div className="md:hidden">
              <PatientCardList patients={data.items} />
            </div>
          </div>
          <Pagination
            page={data.page}
            pageSize={data.page_size}
            total={data.total}
            onPageChange={(page) => update({ page })}
          />
        </>
      )}
    </div>
  )
}

type PaginationProps = {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
}

function Pagination({ page, pageSize, total, onPageChange }: PaginationProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const first = (page - 1) * pageSize + 1
  const last = Math.min(page * pageSize, total)

  return (
    <nav
      className="flex flex-col items-center justify-between gap-2 text-sm sm:flex-row"
      aria-label="Pagination"
    >
      <p className="text-muted-foreground">
        Showing {first} to {last} of {total} patients
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </Button>
        <span className="px-2 tabular-nums">
          Page {page} of {pageCount}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= pageCount}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </nav>
  )
}

function ListSkeleton() {
  return (
    <div className="space-y-3" aria-busy aria-label="Loading patients">
      {Array.from({ length: 8 }, (_, index) => (
        <Skeleton key={index} className="h-10 w-full" />
      ))}
    </div>
  )
}

type MessageProps = { title: string; detail?: string; action?: React.ReactNode }

function Message({ title, detail, action }: MessageProps) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed px-4 py-12 text-center">
      <p className="font-medium">{title}</p>
      {detail && <p className="text-muted-foreground text-sm">{detail}</p>}
      {action}
    </div>
  )
}
