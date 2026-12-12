import { MonitorSmartphone, UserRound, type LucideIcon } from 'lucide-react';

export type NavItem = { title: string; path: string; icon: LucideIcon };
export type NavGroup = { title: string; items: NavItem[] };

/** The sidebar, and the source of breadcrumb names. */
export const NAVIGATION: NavGroup[] = [
  {
    title: 'Account',
    items: [
      { title: 'Your profile', path: '/account/profile', icon: UserRound },
      { title: 'Signed-in devices', path: '/account/sessions', icon: MonitorSmartphone },
    ],
  },
];
