import { HttpErrorResponse } from '@angular/common/http';

/** RFC 7807 ProblemDetails, as returned by the API for every error. */
interface ProblemDetails {
  title?: string;
  detail?: string;
  errors?: Record<string, string[]>;
}

export const API_UNREACHABLE_MESSAGE = 'Cannot reach the API. Check the server and network connection.';

/**
 * Turns an API error into a user-facing message. Per-status overrides let each form phrase
 * common cases (401, 409, ...) in its own words; otherwise the API's ProblemDetails title is used.
 */
export function apiErrorMessage(
  error: unknown,
  fallback: string,
  overrides: Partial<Record<number, string>> = {},
): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;
  if (error.status === 0) return API_UNREACHABLE_MESSAGE;

  const problem = error.error as ProblemDetails | null;
  // 429 covers both rate limiting and account lockout; the API's title says which and for how long.
  if (error.status === 429) {
    return overrides[429] ?? problem?.title ?? 'Too many attempts. Please wait and try again.';
  }

  const override = overrides[error.status];
  if (override) return override;

  // 503: a service the request needs is down (e.g. email delivery); the API's title says what to do.
  if (error.status === 503 && problem?.title) return problem.title;

  const firstValidationError = problem?.errors ? Object.values(problem.errors)[0]?.[0] : undefined;
  if (error.status >= 400 && error.status < 500) {
    return firstValidationError || problem?.detail || problem?.title || fallback;
  }
  return fallback;
}
