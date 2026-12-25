import type { ComponentType } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';
import { FullPageSpinner } from '@/components/shared/states';
import type { Permission } from '@/features/auth/current-user';
import { RequireAuth } from '@/features/auth/require-auth';
import { RequirePermission } from '@/features/auth/require-permission';
import { SignInPage } from '@/features/auth/sign-in-page';
import { PROGRAM_LEVELS, SESSIONS, type LookupConfig } from '@/features/lookups/config';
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
        // The self-service portal, for cardholders instead of staff
        path: '/my',
        lazy: async () => ({ Component: (await import('@/features/portal/portal-page')).PortalPage }),
      },
      {
        element: <RequireAuth />,
        children: [
          // Fills the whole screen, so it is not inside the shell
          protectedPage('/gate', 'gate.validate', async () => (await import('@/features/gate/gate-page')).GatePage),
          // Prints without the shell around it
          protectedPage(
            '/inside/print',
            'scan.read',
            async () => (await import('@/features/gate/roll-call-page')).RollCallPage,
          ),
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
                    '/people/:typeKey/:id',
                    'person.read',
                    async () => (await import('@/features/people/person-page')).PersonPage,
                  ),
                  protectedPage(
                    '/photo-approvals',
                    'person.manage',
                    async () => (await import('@/features/photo-approvals/photo-approvals-page')).PhotoApprovalsPage,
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
                  protectedPage(
                    '/attendance-setup',
                    'person_type.manage',
                    async () => (await import('@/features/attendance/attendance-setup-page')).AttendanceSetupPage,
                  ),
                  protectedPage(
                    '/request-cards',
                    'card.request',
                    async () => (await import('@/features/cards/bulk-request-page')).BulkRequestPage,
                  ),
                  protectedPage(
                    '/print-queue',
                    'card.print',
                    async () => (await import('@/features/cards/print-queue-page')).PrintQueuePage,
                  ),
                  protectedPage(
                    '/assign-rfid',
                    'card.assign',
                    async () => (await import('@/features/cards/assign-rfid-page')).AssignRfidPage,
                  ),
                  protectedPage(
                    '/delivery',
                    'card.deliver',
                    async () => (await import('@/features/cards/delivery-page')).DeliveryPage,
                  ),
                  protectedPage(
                    '/payments',
                    'payment.manage',
                    async () => (await import('@/features/payments/payments-page')).PaymentsPage,
                  ),
                  protectedPage(
                    '/cards',
                    'card.read',
                    async () => (await import('@/features/cards/cards-page')).CardsPage,
                  ),
                  protectedPage(
                    '/cards/:id',
                    'card.read',
                    async () => (await import('@/features/cards/card-page')).CardPage,
                  ),
                  protectedPage(
                    '/card-types',
                    'design.manage',
                    async () => (await import('@/features/card-types/card-types-page')).CardTypesPage,
                  ),
                  protectedPage(
                    '/designs',
                    'design.manage',
                    async () => (await import('@/features/designs/designs-page')).DesignsPage,
                  ),
                  protectedPage(
                    '/bank-details',
                    'settings.manage',
                    async () => (await import('@/features/payments/bank-details-page')).BankDetailsPage,
                  ),
                  protectedPage(
                    '/reports',
                    'report.read',
                    async () => (await import('@/features/reports/reports-page')).ReportsPage,
                  ),
                  protectedPage(
                    '/audit-log',
                    'audit.read',
                    async () => (await import('@/features/audit-log/audit-log-page')).AuditLogPage,
                  ),
                  protectedPage(
                    '/inside',
                    'scan.read',
                    async () => (await import('@/features/gate/inside-page')).InsidePage,
                  ),
                  protectedPage(
                    '/scans',
                    'scan.read',
                    async () => (await import('@/features/gate/scans-page')).ScansPage,
                  ),
                  protectedPage(
                    '/gate-setup',
                    'gate.manage',
                    async () => (await import('@/features/gate/gate-setup-page')).GateSetupPage,
                  ),
                  protectedPage(
                    '/imports/:id',
                    'person.import',
                    async () => (await import('@/features/imports/open-import')).OpenImport,
                  ),
                  protectedPage(
                    '/departments',
                    'lookup.manage',
                    async () => (await import('@/features/lookups/departments-page')).DepartmentsPage,
                  ),
                  // Programs are managed with their departments
                  { path: '/programs', element: <Navigate to="/departments" replace /> },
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
