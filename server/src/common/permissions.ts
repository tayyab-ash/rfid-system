/**
 * Everything a role can allow. To add one: list it here, put @Can() on the
 * routes it protects, and it appears in the roles screen by itself.
 *
 * Permissions in a `byPersonType` group can be given for everyone or only for
 * chosen person types. Routes using them must also check the type of the
 * person involved, with assertCan() or permittedTypes().
 */
export const PERMISSION_GROUPS = [
  {
    title: 'People',
    byPersonType: true,
    permissions: [
      { key: 'person.read', label: 'View people' },
      { key: 'person.manage', label: 'Add and edit people' },
      { key: 'person.block', label: 'Block and unblock people' },
      { key: 'person.delete', label: 'Delete people' },
      { key: 'person.import', label: 'Import people from a file' },
    ],
  },
  {
    title: 'Cards',
    byPersonType: true,
    permissions: [
      { key: 'card.read', label: 'View cards' },
      { key: 'card.request', label: 'Request cards and report them lost' },
      { key: 'card.print', label: 'Print cards' },
      { key: 'card.assign', label: 'Assign RFID numbers' },
      { key: 'card.deliver', label: 'Deliver cards' },
      { key: 'card.override', label: 'Correct the status of any card' },
      { key: 'payment.manage', label: 'See and record reprint payments' },
      { key: 'scan.read', label: 'View the scan log' },
    ],
  },
  {
    title: 'Gate',
    byPersonType: false,
    permissions: [
      { key: 'gate.validate', label: 'Check cards on the gate screen' },
      { key: 'gate.manage', label: 'Set up gate rules and devices' },
    ],
  },
  {
    title: 'Reports',
    byPersonType: true,
    permissions: [
      { key: 'report.read', label: 'View reports' },
      {
        key: 'data.export',
        label: 'Save lists as files, for what they can see',
      },
    ],
  },
  {
    title: 'Organization',
    byPersonType: false,
    permissions: [
      { key: 'person_type.manage', label: 'Set up person types and fields' },
      {
        key: 'lookup.manage',
        label: 'Manage departments, programs, levels and sessions',
      },
      { key: 'design.manage', label: 'Manage card types, fees and designs' },
      { key: 'settings.manage', label: 'Change branding and bank details' },
    ],
  },
  {
    title: 'Users and roles',
    byPersonType: false,
    permissions: [
      { key: 'user.read', label: 'View users' },
      { key: 'user.manage', label: 'Invite, edit and disable users' },
      { key: 'role.read', label: 'View roles' },
      { key: 'role.manage', label: 'Create and edit roles' },
      { key: 'audit.read', label: 'View the audit log of all changes' },
    ],
  },
] as const;

export type Permission =
  (typeof PERMISSION_GROUPS)[number]['permissions'][number]['key'];

export const ALL_PERMISSIONS: Permission[] = PERMISSION_GROUPS.flatMap(
  (group) => group.permissions.map(({ key }) => key),
);

export const PERMISSIONS_BY_TYPE: ReadonlySet<string> = new Set(
  PERMISSION_GROUPS.filter(({ byPersonType }) => byPersonType).flatMap(
    (group) => group.permissions.map(({ key }) => key),
  ),
);

/**
 * A permission as given to a role: "person.read" for everyone, or
 * "person.read:<person type id>" for one type.
 */
export type Grant = string;

export const EVERYONE = '*';

export function parseGrant(grant: Grant): {
  permission: string;
  scope: string;
} {
  const [permission, scope = EVERYONE] = grant.split(':');
  return { permission, scope };
}

export const toGrant = (permission: string, scope: string): Grant =>
  scope === EVERYONE ? permission : `${permission}:${scope}`;

/** Whether the permission exists and may be limited the way this grant is. */
export function isKnownGrant(
  grant: Grant,
  personTypeIds: ReadonlySet<string>,
): boolean {
  const { permission, scope } = parseGrant(grant);
  if (toGrant(permission, scope) !== grant) return false;
  if (scope === EVERYONE) {
    return (ALL_PERMISSIONS as string[]).includes(permission);
  }
  return PERMISSIONS_BY_TYPE.has(permission) && personTypeIds.has(scope);
}
