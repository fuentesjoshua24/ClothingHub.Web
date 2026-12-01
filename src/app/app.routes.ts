import { Routes } from '@angular/router';
import { authGuard, guestGuard, roleGuard } from './core/auth/auth.guards';
import { STAFF_ROLES } from './core/auth/auth.models';

export const routes: Routes = [
  {
    // Back office: sidebar layout, staff only. The API enforces the same rules (403) regardless.
    path: 'admin',
    canActivate: [authGuard, roleGuard],
    data: { roles: STAFF_ROLES },
    loadComponent: () => import('./layout/admin-shell/admin-shell').then((m) => m.AdminShell),
    children: [
      {
        path: 'users',
        title: 'Users · ClothingHub Admin',
        loadComponent: () => import('./features/admin/users/admin-users').then((m) => m.AdminUsers),
      },
      { path: '', pathMatch: 'full', redirectTo: 'users' },
    ],
  },
  {
    // Public storefront: header + footer. Browsing never requires an account.
    path: '',
    loadComponent: () => import('./layout/store-layout/store-layout').then((m) => m.StoreLayout),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'ClothingHub',
        loadComponent: () => import('./features/home/home').then((m) => m.Home),
      },
      {
        path: 'login',
        title: 'Sign in · ClothingHub',
        canActivate: [guestGuard],
        loadComponent: () => import('./features/auth/login').then((m) => m.Login),
      },
      {
        // Target of the emailed or administrator-issued reset link (/reset-password#email=...&token=...).
        // No guard: a signed-in user following a reset link should still see the form.
        path: 'reset-password',
        title: 'Reset password · ClothingHub',
        loadComponent: () => import('./features/auth/login').then((m) => m.Login),
      },
      {
        // Target of the emailed verification link (/verify-email#email=...&token=...). No guard: the link may
        // be opened in a browser that is not signed in.
        path: 'verify-email',
        title: 'Verify email · ClothingHub',
        loadComponent: () => import('./features/auth/verify-email').then((m) => m.VerifyEmail),
      },
      {
        path: 'terms',
        title: 'Terms & Privacy · ClothingHub',
        loadComponent: () => import('./features/legal/terms').then((m) => m.Terms),
      },
      {
        path: 'account',
        title: 'My account · ClothingHub',
        canActivate: [authGuard],
        loadComponent: () => import('./features/account/account').then((m) => m.Account),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
