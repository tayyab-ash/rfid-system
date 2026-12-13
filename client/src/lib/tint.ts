const TINTS = [
  'bg-accent text-accent-foreground',
  'bg-saffron-soft text-saffron-ink',
  'bg-info-soft text-info',
  'bg-success-soft text-success',
  'bg-warning-soft text-warning',
];

/** A background for someone's initials. The same name always gets the same one. */
export function tintOf(name: string): string {
  let hash = 0;
  for (const letter of name) hash = (hash * 31 + letter.codePointAt(0)!) >>> 0;
  return TINTS[hash % TINTS.length];
}
