/**
 * Thin fetch wrapper. Every request goes through `/api`, which Vite (dev) and
 * nginx (Docker) proxy to FastAPI. Non-2xx responses become an `ApiError`, so
 * TanStack Query surfaces them through its `error` state.
 */
const BASE_URL = '/api'

/** FastAPI's 422 body: `{ detail: [{ loc, msg, type }] }`. Other errors use `{ detail: string }`. */
export type ValidationIssue = { loc: (string | number)[]; msg: string; type: string }

export class ApiError extends Error {
  readonly status: number
  readonly detail: unknown

  constructor(status: number, detail: unknown, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }

  /** Field-level errors keyed by field name, for mapping 422s onto a form. */
  get fieldErrors(): Record<string, string> {
    if (this.status !== 422 || !Array.isArray(this.detail)) return {}
    const out: Record<string, string> = {}
    for (const issue of this.detail as ValidationIssue[]) {
      const field = issue.loc.filter((part) => part !== 'body').join('.')
      if (field && !out[field]) out[field] = issue.msg
    }
    return out
  }
}

export class NetworkError extends Error {
  constructor() {
    super("Can't reach the server. Check your connection and try again.")
    this.name = 'NetworkError'
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    })
  } catch (error) {
    // A cancelled request isn't a network failure. Let it through for TanStack Query to ignore.
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new NetworkError()
  }

  if (res.status === 204) return undefined as T

  const body: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    const detail = (body as { detail?: unknown } | null)?.detail
    const message = typeof detail === 'string' ? detail : `Request failed with status ${res.status}`
    throw new ApiError(res.status, detail, message)
  }
  return body as T
}
