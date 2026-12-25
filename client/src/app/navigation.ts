import {
  Banknote,
  CalendarCheck,
  CopyPlus,
  CreditCard,
  DoorOpen,
  History,
  ScanLine,
  HandHelping,
  IdCard,
  ImageUp,
  Landmark,
  LayoutTemplate,
  Nfc,
  Printer,
  Building2,
  ChartColumn,
  LayoutDashboard,
  ScrollText,
  CalendarRange,
  Layers,
  MonitorSmartphone,
  Palette,
  ShieldCheck,
  UserCheck,
  UserRound,
  UserRoundCog,
  Contact,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { useCan, type Permission } from '@/features/auth/current-user';
import type { QueueCounts } from '@/features/cards/api';
import { usePermittedTypes } from '@/features/person-types/api';

export type NavItem = {
  title: string;
  path: string;
  icon: LucideIcon;
  /** Without one, every signed-in user sees the item. Of several, one is enough. */
  permission?: Permission | readonly Permission[];
  /** Shows how many cards wait there. */
  queue?: keyof QueueCounts;
  /** The key of a person type. Shows how many people there are. */
  peopleKey?: string;
};
export type NavGroup = {
  title: string;
  items: NavItem[];
  /** Shown in the user menu instead of the sidebar. */
  isInUserMenu?: boolean;
};

/** Any of these puts something on the dashboard. */
const ON_DASHBOARD = [
  'person.read',
  'card.read',
  'card.print',
  'card.assign',
  'card.deliver',
  'payment.manage',
  'scan.read',
] as const;

const OVERVIEW: NavGroup = {
  title: 'Overview',
  items: [
    { title: 'Dashboard', path: '/', icon: LayoutDashboard, permission: ON_DASHBOARD },
    { title: 'Reports', path: '/reports', icon: ChartColumn, permission: 'report.read' },
  ],
};

const PHOTO_APPROVALS: NavItem = {
  title: 'Photos to approve',
  path: '/photo-approvals',
  icon: ImageUp,
  permission: 'person.manage',
};

const FIXED_GROUPS: NavGroup[] = [
  {
    title: 'Cards',
    items: [
      { title: 'Request cards', path: '/request-cards', icon: CopyPlus, permission: 'card.request' },
      { title: 'Print queue', path: '/print-queue', icon: Printer, permission: 'card.print', queue: 'print' },
      { title: 'Assign RFID', path: '/assign-rfid', icon: Nfc, permission: 'card.assign', queue: 'assign' },
      { title: 'Delivery', path: '/delivery', icon: HandHelping, permission: 'card.deliver', queue: 'deliver' },
      { title: 'Payments', path: '/payments', icon: Banknote, permission: 'payment.manage', queue: 'pay' },
      { title: 'All cards', path: '/cards', icon: IdCard, permission: 'card.read' },
    ],
  },
  {
    title: 'Gate',
    items: [
      { title: 'Gate screen', path: '/gate', icon: ScanLine, permission: 'gate.validate' },
      { title: 'Inside now', path: '/inside', icon: UserCheck, permission: 'scan.read' },
      { title: 'Scan log', path: '/scans', icon: History, permission: 'scan.read' },
      { title: 'Gate setup', path: '/gate-setup', icon: DoorOpen, permission: 'gate.manage' },
    ],
  },
  {
    title: 'Organization',
    items: [
      { title: 'Departments', path: '/departments', icon: Building2, permission: 'lookup.manage' },
      { title: 'Program levels', path: '/program-levels', icon: Layers, permission: 'lookup.manage' },
      { title: 'Academic sessions', path: '/academic-sessions', icon: CalendarRange, permission: 'lookup.manage' },
    ],
  },
  {
    title: 'Administration',
    items: [
      { title: 'Users', path: '/users', icon: UsersRound, permission: 'user.read' },
      { title: 'Roles', path: '/roles', icon: ShieldCheck, permission: 'role.read' },
      { title: 'Person types', path: '/person-types', icon: UserRoundCog, permission: 'person_type.manage' },
      {
        title: 'Attendance setup',
        path: '/attendance-setup',
        icon: CalendarCheck,
        permission: 'person_type.manage',
      },
      { title: 'Card types', path: '/card-types', icon: CreditCard, permission: 'design.manage' },
      { title: 'Designs', path: '/designs', icon: LayoutTemplate, permission: 'design.manage' },
      { title: 'Bank details', path: '/bank-details', icon: Landmark, permission: 'settings.manage' },
      { title: 'Branding', path: '/branding', icon: Palette, permission: 'settings.manage' },
      { title: 'Audit log', path: '/audit-log', icon: ScrollText, permission: 'audit.read' },
    ],
  },
  {
    title: 'Account',
    isInUserMenu: true,
    items: [
      { title: 'Your profile', path: '/account/profile', icon: UserRound },
      { title: 'Signed-in devices', path: '/account/sessions', icon: MonitorSmartphone },
    ],
  },
];

/** What this user can open: the sidebar, the user menu, the quick search and the names of pages. */
export function useNavigation(): NavGroup[] {
  const can = useCan();
  const people: NavGroup = {
    title: 'People',
    items: usePermittedTypes('person.read').map(({ key, pluralName }) => ({
      title: pluralName,
      path: `/people/${key}`,
      peopleKey: key,
      icon: Contact,
    })),
  };
  // Photos only come in from people who can use the self-service portal
  if (usePermittedTypes('person.manage').some(({ hasPortal }) => hasPortal)) people.items.push(PHOTO_APPROVALS);
  const isVisible = ({ permission }: NavItem) =>
    !permission || (typeof permission === 'string' ? can(permission) : permission.some((one) => can(one)));
  return [OVERVIEW, people, ...FIXED_GROUPS]
    .map((group) => ({ ...group, items: group.items.filter(isVisible) }))
    .filter((group) => group.items.length > 0);
}

/** Whether the address is this page or one below it. */
export const isWithin = (pathname: string, path: string): boolean =>
  pathname === path || pathname.startsWith(`${path}/`);
