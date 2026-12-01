import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

/** Requests whose 401 is an expected answer, handled by the caller rather than "session expired". */
const SELF_HANDLED_401_PATHS = [
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/logout',
  '/api/users/me',
];

/**
 * Sends the auth cookie with API requests (never to other origins) and ends the client session when an
 * authenticated API call returns 401 (expired, revoked or deactivated account).
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const apiPrefix = `${environment.apiUrl.replace(/\/$/, '')}/api/`;
  if (!request.url.startsWith(apiPrefix)) return next(request);

  const auth = inject(AuthService);
  const router = inject(Router);
  const selfHandled = SELF_HANDLED_401_PATHS.some((path) => request.url.split('?')[0].endsWith(path));

  return next(request.clone({ withCredentials: true })).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401 && !selfHandled) {
        auth.clearSession();
        void router.navigate(['/login'], { replaceUrl: true, queryParams: { sessionExpired: 'revoked' } });
      }
      return throwError(() => error);
    }),
  );
};
