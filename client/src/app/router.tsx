import { Navigate, type RouteObject } from 'react-router-dom';
import { FullPageSpinner } from '@/components/shared/states';
import { RequireAuth } from '@/features/auth/require-auth';
import { SignInPage } from '@/features/auth/sign-in-page';
import { AppShell } from './app-shell';
import { NotFoundPage } from './not-found-page';
import { RouteError } from './route-error';

/** Pages load on demand, and a failing page keeps the shell usable. */
export const routes: RouteObject[] = [
  {
    errorElement: <RouteError />,
    HydrateFallback: FullPageSpinner,
    children: [
      { path: '/sign-in', element: <SignInPage /> },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppShell />,
            children: [
              {
                errorElement: <RouteError />,
                children: [
                  { index: true, element: <Navigate to="/account/profile" replace /> },
                  {
                    path: '/account/profile',
                    lazy: async () => ({ Component: (await import('@/features/account/profile-page')).ProfilePage }),
                  },
                  {
                    path: '/account/sessions',
                    lazy: async () => ({ Component: (await import('@/features/account/sessions-page')).SessionsPage }),
                  },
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
