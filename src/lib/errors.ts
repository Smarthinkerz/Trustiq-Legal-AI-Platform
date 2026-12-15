import type { ContentfulStatusCode } from 'hono/utils/http-status'

export class HttpError extends Error {
  constructor(
    public status: ContentfulStatusCode,
    public code: string,
    message: string,
    public details?: unknown
  ) {
    super(message)
  }
}

export const badRequest = (message: string, details?: unknown) => new HttpError(400, 'bad_request', message, details)
export const unauthorized = (message = 'Authentication required') => new HttpError(401, 'unauthorized', message)
export const forbidden = (message = 'You do not have permission to perform this action') => new HttpError(403, 'forbidden', message)
export const notFound = (what = 'Resource') => new HttpError(404, 'not_found', `${what} not found`)
export const conflict = (message: string) => new HttpError(409, 'conflict', message)
export const paymentRequired = (code: string, message: string) => new HttpError(402, code, message)
export const tooMany = (message = 'Too many requests. Please try again shortly.') => new HttpError(429, 'rate_limited', message)
/** Megabytes to show people, e.g. 15 or 2.5. */
export const megabytes = (bytes: number) => Math.round(bytes / 104857.6) / 10
/** 413 that tells the person the limit; the app shows it in their language from `max_mb`. */
export const fileTooLarge = (maxBytes: number, what = 'Files') =>
  new HttpError(413, 'file_too_large', `${what} can be up to ${megabytes(maxBytes)} MB.`, { max_mb: megabytes(maxBytes) })
export const unavailable = (code: string, message: string) => new HttpError(503, code, message)

/** True for a PostgreSQL unique violation, such as a second identical request racing the first one. */
export const isUniqueViolation = (err: unknown) => (err as { code?: unknown } | null)?.code === '23505'

// PostgreSQL refuses some values that passed validation: a NUL character in text (22021, 22P05), text longer than its
// column (22001), a number out of range (22003), a date or time that does not exist (22007, 22008), a value of the
// wrong type (22P02) and a check constraint (23514). These come from the request, not from a fault on our side.
const BAD_VALUE_CODES = new Set(['22021', '22P05', '22001', '22003', '22007', '22008', '22P02', '23514'])

/** True when the database refused a value sent in the request, so the answer should be 400, not 500. */
export const isBadValue = (err: unknown) => BAD_VALUE_CODES.has(String((err as { code?: unknown } | null)?.code ?? ''))
