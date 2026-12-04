import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { authGuard, permissionGuard } from './auth.guards';
import { administrator, customer, productManager, superAdministrator } from '../../../testing/test-users';
import { ApiUser } from './auth.models';
import { AuthService } from './auth.service';
import { Permissions } from './permissions';

describe('auth guards', () => {
  let user: ApiUser | null;

  beforeEach(() => {
    user = null;
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const auth = TestBed.inject(AuthService);
    vi.spyOn(auth, 'ensureSession').mockImplementation(() => {
      auth.currentUser.set(user);
      return Promise.resolve(user);
    });
  });

  afterEach(() => vi.restoreAllMocks());

  const run = (guard: typeof authGuard, data: Record<string, unknown> = {}, url = '/admin/users') =>
    TestBed.runInInjectionContext(() =>
      guard({ data } as unknown as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    ) as Promise<boolean | UrlTree>;

  const serialize = (result: boolean | UrlTree) =>
    result instanceof UrlTree ? TestBed.inject(Router).serializeUrl(result) : result;

  it('sends anonymous users to login with a returnUrl', async () => {
    expect(serialize(await run(authGuard))).toBe('/login?returnUrl=%2Fadmin%2Fusers');
  });

  it('lets any staff member into the back office (no permission listed)', async () => {
    for (const staff of [administrator, superAdministrator, productManager]) {
      user = staff;
      expect(await run(permissionGuard)).toBe(true);
    }
  });

  it('sends customers from the back office to the store', async () => {
    user = customer;
    expect(serialize(await run(permissionGuard))).toBe('/');
  });

  it('lets staff open a page when they hold one of its permissions', async () => {
    user = administrator;
    expect(await run(permissionGuard, { permissions: [Permissions.UserView] })).toBe(true);
  });

  it('sends staff without the page permission to the back-office overview', async () => {
    user = productManager;
    expect(serialize(await run(permissionGuard, { permissions: [Permissions.UserView] }))).toBe('/admin');
  });

  it('sends customers away from permission pages to the store', async () => {
    user = customer;
    expect(serialize(await run(permissionGuard, { permissions: [Permissions.AuditView] }))).toBe('/');
  });
});
