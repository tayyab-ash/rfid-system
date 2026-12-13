import {
  Banknote,
  CreditCard,
  HandHelping,
  IdCard,
  Landmark,
  LayoutTemplate,
  Nfc,
  Printer,
  Building2,
  CalendarRange,
  GraduationCap,
  Layers,
  MonitorSmartphone,
  Palette,
  ShieldCheck,
  UserRound,
  UserRoundCog,
  Contact,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { useCan, type Permission } from '@/features/auth/current-user';
import { usePermittedTypes } from '@/features/person-types/api';

export type NavItem = {
  title: string;
  path: string;
  icon: LucideIcon;
  /** Without one, every signed-in user sees the item. */
  permission?: Permission;
};
export type NavGroup = { title: string; items: NavItem[] };

const FIXED_GROUPS: NavGroup[] = [
  {
    title: 'Cards',
    items: [
      { title: 'Print queue', path: '/print-queue', icon: Printer, permission: 'card.print' },
      { title: 'Assign RFID', path: '/assign-rfid', icon: Nfc, permission: 'card.assign' },
      { title: 'Delivery', path: '/delivery', icon: HandHelping, permission: 'card.deliver' },
      { title: 'Payments', path: '/payments', icon: Banknote, permission: 'payment.manage' },
      { title: 'All cards', path: '/cards', icon: IdCard, permission: 'card.read' },
    ],
  },
  {
    title: 'Organization',
    items: [
      { title: 'Departments', path: '/departments', icon: Building2, permission: 'lookup.manage' },
      { title: 'Programs', path: '/programs', icon: GraduationCap, permission: 'lookup.manage' },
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
      { title: 'Card types', path: '/card-types', icon: CreditCard, permission: 'design.manage' },
      { title: 'Designs', path: '/designs', icon: LayoutTemplate, permission: 'design.manage' },
      { title: 'Bank details', path: '/bank-details', icon: Landmark, permission: 'settings.manage' },
      { title: 'Branding', path: '/branding', icon: Palette, permission: 'settings.manage' },
    ],
  },
  {
    title: 'Account',
    items: [
      { title: 'Your profile', path: '/account/profile', icon: UserRound },
      { title: 'Signed-in devices', path: '/account/sessions', icon: MonitorSmartphone },
    ],
  },
];

/** What this user can open: the sidebar, and the source of breadcrumb names. */
export function useNavigation(): NavGroup[] {
  const can = useCan();
  const people: NavGroup = {
    title: 'People',
    items: usePermittedTypes('person.read').map(({ key, pluralName }) => ({
      title: pluralName,
      path: `/people/${key}`,
      icon: Contact,
    })),
  };
  return [people, ...FIXED_GROUPS]
    .map((group) => ({ ...group, items: group.items.filter(({ permission }) => !permission || can(permission)) }))
    .filter((group) => group.items.length > 0);
}

/** Whether the address is this page or one below it. */
export const isWithin = (pathname: string, path: string): boolean =>
  pathname === path || pathname.startsWith(`${path}/`);
