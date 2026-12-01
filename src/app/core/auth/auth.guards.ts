import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/** Requires a signed-in user. Unauthenticated users go to /login with a returnUrl. */
export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  try {
    return (await auth.ensureSession())
      ? true
      : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  } catch {
    return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url, apiUnavailable: 'true' } });
  }
};

/**
 * Requires one of the roles in `route.data.roles`. Use after authGuard (it is applied on the parent
 * admin route). UI-only protection: the API returns 403 for the same endpoints regardless.
 */
export const roleGuard: CanActivateFn = async (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const roles = route.data['roles'] as readonly string[] | undefined;
  try {
    await auth.ensureSession();
  } catch {
    return router.createUrlTree(['/login'], { queryParams: { apiUnavailable: 'true' } });
  }
  return auth.hasAnyRole(roles) ? true : router.createUrlTree(['/']);
};

/** Keeps signed-in users away from the login page. */
export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  try {
    return (await auth.ensureSession()) ? router.createUrlTree(['/account']) : true;
  } catch {
    return true;
  }
};
