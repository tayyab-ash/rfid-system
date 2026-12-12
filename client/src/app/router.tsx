import type { ComponentType } from 'react';
import { type RouteObject } from 'react-router-dom';
import { FullPageSpinner } from '@/components/shared/states';
import type { Permission } from '@/features/auth/current-user';
import { RequireAuth } from '@/features/auth/require-auth';
import { RequirePermission } from '@/features/auth/require-permission';
import { SignInPage } from '@/features/auth/sign-in-page';
import { DEPARTMENTS, PROGRAM_LEVELS, PROGRAMS, SESSIONS, type LookupConfig } from '@/features/lookups/config';
import { AppShell } from './app-shell';
import { NotFoundPage } from './not-found-page';
import { RouteError } from './route-error';
import { StartPage } from './start-page';

function protectedPage(path: string, permission: Permission, load: () => Promise<ComponentType>): RouteObject {
  return {
    element: <RequirePermission permission={permission} />,
    children: [{ path, lazy: async () => ({ Component: await load() }) }],
  };
}

/** One screen serves all these lists. The key gives each its own state. */
const lookupPage = (config: LookupConfig): RouteObject =>
  protectedPage(`/${config.path}`, 'lookup.manage', async () => {
    const { LookupPage } = await import('@/features/lookups/lookup-page');
    return () => <LookupPage key={config.path} config={config} />;
  });

/** Pages load on demand, and a failing page keeps the shell usable. */
export const routes: RouteObject[] = [
  {
    errorElement: <RouteError />,
    HydrateFallback: FullPageSpinner,
    children: [
      { path: '/sign-in', element: <SignInPage /> },
      {
        path: '/forgot-password',
        lazy: async () => ({ Component: (await import('@/features/auth/forgot-password-page')).ForgotPasswordPage }),
      },
      {
        path: '/set-password',
        lazy: async () => ({ Component: (await import('@/features/auth/set-password-page')).SetPasswordPage }),
      },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppShell />,
            children: [
              {
                errorElement: <RouteError />,
                children: [
                  { index: true, element: <StartPage /> },
                  {
                    path: '/account/profile',
                    lazy: async () => ({ Component: (await import('@/features/account/profile-page')).ProfilePage }),
                  },
                  {
                    path: '/account/sessions',
                    lazy: async () => ({ Component: (await import('@/features/account/sessions-page')).SessionsPage }),
                  },
                  protectedPage(
                    '/users',
                    'user.read',
                    async () => (await import('@/features/users/users-page')).UsersPage,
                  ),
                  protectedPage(
                    '/roles',
                    'role.read',
                    async () => (await import('@/features/roles/roles-page')).RolesPage,
                  ),
                  protectedPage(
                    '/branding',
                    'settings.manage',
                    async () => (await import('@/features/branding/branding-page')).BrandingPage,
                  ),
                  protectedPage(
                    '/people/:typeKey',
                    'person.read',
                    async () => (await import('@/features/people/people-page')).PeoplePage,
                  ),
                  protectedPage(
                    '/people/:typeKey/import',
                    'person.import',
                    async () => (await import('@/features/imports/import-page')).ImportPage,
                  ),
                  protectedPage(
                    '/people/:typeKey/:id',
                    'person.read',
                    async () => (await import('@/features/people/person-page')).PersonPage,
                  ),
                  protectedPage(
                    '/person-types',
                    'person_type.manage',
                    async () => (await import('@/features/person-types/person-types-page')).PersonTypesPage,
                  ),
                  protectedPage(
                    '/person-types/:id',
                    'person_type.manage',
                    async () => (await import('@/features/person-types/person-type-page')).PersonTypePage,
                  ),
                  lookupPage(DEPARTMENTS),
                  lookupPage(PROGRAMS),
                  lookupPage(PROGRAM_LEVELS),
                  lookupPage(SESSIONS),
                  { path: '*', element: <NotFoundPage /> },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
];
