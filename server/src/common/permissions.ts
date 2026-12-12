/**
 * Everything a role can allow. To add one: list it here, put @Can() on the
 * routes it protects, and it appears in the roles screen by itself.
 */
export const PERMISSION_GROUPS = [
  {
    title: 'Users and roles',
    permissions: [
      { key: 'user.read', label: 'View users' },
      { key: 'user.manage', label: 'Invite, edit and disable users' },
      { key: 'role.read', label: 'View roles' },
      { key: 'role.manage', label: 'Create and edit roles' },
    ],
  },
  {
    title: 'Organization',
    permissions: [
      {
        key: 'lookup.manage',
        label: 'Manage departments, programs, levels and sessions',
      },
      { key: 'settings.manage', label: 'Change branding' },
    ],
  },
] as const;

export type Permission =
  (typeof PERMISSION_GROUPS)[number]['permissions'][number]['key'];

export const ALL_PERMISSIONS: Permission[] = PERMISSION_GROUPS.flatMap(
  (group) => group.permissions.map(({ key }) => key),
);
