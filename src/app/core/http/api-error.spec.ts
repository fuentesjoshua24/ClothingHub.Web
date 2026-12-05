import { HttpErrorResponse } from '@angular/common/http';
import { API_UNREACHABLE_MESSAGE, apiErrorMessage } from './api-error';

const httpError = (status: number, error: unknown = null) => new HttpErrorResponse({ status, error });

describe('apiErrorMessage', () => {
  it('uses the first validation error from ProblemDetails', () => {
    const error = httpError(400, { title: 'One or more validation errors occurred.', errors: { Password: ['Too short'] } });
    expect(apiErrorMessage(error, 'fallback')).toBe('Too short');
  });

  it('uses the ProblemDetails title for business errors', () => {
    expect(apiErrorMessage(httpError(400, { title: 'The current password is incorrect.' }), 'fallback'))
      .toBe('The current password is incorrect.');
  });

  it('prefers per-status overrides', () => {
    expect(apiErrorMessage(httpError(409, { title: 'x' }), 'fallback', { 409: 'Exists' })).toBe('Exists');
  });

  it('handles network and rate-limit errors', () => {
    expect(apiErrorMessage(httpError(0), 'fallback')).toBe(API_UNREACHABLE_MESSAGE);
    expect(apiErrorMessage(httpError(429), 'fallback')).toContain('Too many');
  });

  it('shows the account lockout message from the API', () => {
    const title = 'Too many failed sign-in attempts. Try again in 15 minutes, or reset your password.';
    expect(apiErrorMessage(httpError(429, { title }), 'fallback')).toBe(title);
  });

  it('never surfaces server error details', () => {
    expect(apiErrorMessage(httpError(500, { title: 'stack trace' }), 'fallback')).toBe('fallback');
  });

  it('shows the API message when a service the request needs is unavailable (503)', () => {
    const title = "There's a problem sending email right now. Please contact the store administrator.";
    expect(apiErrorMessage(httpError(503, { title }), 'fallback')).toBe(title);
    expect(apiErrorMessage(httpError(503), 'fallback')).toBe('fallback');
  });
});
