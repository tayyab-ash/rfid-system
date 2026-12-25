import { Link } from 'react-router-dom';
import { useCan } from '@/features/auth/current-user';

type PersonCellProps = {
  person: { id: string; typeId: string; fullName: string; identifier: string };
  from: string;
  to: string;
};

/** Someone in a report. Leads to their scans in the period, for those who may see them. */
export function PersonCell({ person, from, to }: PersonCellProps) {
  const can = useCan();
  const name = (
    <>
      <span className="block font-medium">{person.fullName}</span>
      <span className="text-muted-foreground block font-mono text-[0.75rem] leading-4">{person.identifier}</span>
    </>
  );
  if (!can('scan.read', person.typeId)) return name;
  return (
    <Link
      to={`/scans?personId=${person.id}&from=${from}&to=${to}`}
      className="block underline-offset-4 hover:underline"
    >
      {name}
    </Link>
  );
}
