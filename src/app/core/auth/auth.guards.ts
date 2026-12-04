import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { isStaff } from './auth.models';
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
 * Requires any of the permissions in `route.data.permissions`; an empty or missing list means any back-office
 * permission (staff). Use after authGuard. Staff without the permission go to the back-office overview,
 * customers to the store. UI-only protection: the API returns 403 for the same endpoints regardless.
 */
export const permissionGuard: CanActivateFn = async (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const permissions = route.data['permissions'] as readonly string[] | undefined;
  let user;
  try {
    user = await auth.ensureSession();
  } catch {
    return router.createUrlTree(['/login'], { queryParams: { apiUnavailable: 'true' } });
  }
  if (auth.hasAnyPermission(permissions)) return true;
  return router.createUrlTree(isStaff(user) ? ['/admin'] : ['/']);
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
