import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { authGuard, roleGuard } from './auth.guards';
import { administrator, customer, superAdministrator } from '../../../testing/test-users';
import { ApiUser, STAFF_ROLES } from './auth.models';
import { AuthService } from './auth.service';

describe('auth guards', () => {
  let user: ApiUser | null;

  beforeEach(() => {
    user = null;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            ensureSession: () => Promise.resolve(user),
            hasAnyRole: (roles: string[]) => !roles?.length || roles.some((r) => user?.roles.includes(r)),
          },
        },
      ],
    });
  });

  const run = (guard: typeof authGuard, data: Record<string, unknown> = {}, url = '/admin/users') =>
    TestBed.runInInjectionContext(() =>
      guard({ data } as unknown as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    ) as Promise<boolean | UrlTree>;

  const serialize = (result: boolean | UrlTree) =>
    result instanceof UrlTree ? TestBed.inject(Router).serializeUrl(result) : result;

  it('sends anonymous users to login with a returnUrl', async () => {
    expect(serialize(await run(authGuard))).toBe('/login?returnUrl=%2Fadmin%2Fusers');
  });

  it('lets administrators into admin routes', async () => {
    user = administrator;
    expect(await run(roleGuard, { roles: STAFF_ROLES })).toBe(true);
  });

  it('lets super administrators into admin routes', async () => {
    user = superAdministrator;
    expect(await run(roleGuard, { roles: STAFF_ROLES })).toBe(true);
  });

  it('redirects customers away from admin routes', async () => {
    user = customer;
    expect(serialize(await run(roleGuard, { roles: STAFF_ROLES }))).toBe('/');
  });
});
