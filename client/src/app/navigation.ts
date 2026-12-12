import {
  Building2,
  CalendarRange,
  GraduationCap,
  Layers,
  MonitorSmartphone,
  Palette,
  ShieldCheck,
  UserRound,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import type { Permission } from '@/features/auth/current-user';

export type NavItem = {
  title: string;
  path: string;
  icon: LucideIcon;
  /** Without one, every signed-in user sees the item. */
  permission?: Permission;
};
export type NavGroup = { title: string; items: NavItem[] };

/** The sidebar, and the source of breadcrumb names. */
export const NAVIGATION: NavGroup[] = [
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
