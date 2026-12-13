/** For numbers people compare letter by letter, such as a card number. */
export function Code({ children }: { children: string | null | undefined }) {
  return children ? <span className="font-mono text-xs">{children}</span> : null;
}
