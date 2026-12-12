import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import type { FieldSetting } from '../../src/modules/people/person-fields';

// The layout of a Pakistani CNIC. Change or clear it in the app elsewhere.
const CNIC: FieldSetting = {
  field: 'nationalId',
  use: 'optional',
  label: 'CNIC/National ID',
  mask: '#####-#######-#',
};

const field = (
  field: FieldSetting['field'],
  use: FieldSetting['use'],
  label: string,
): FieldSetting => ({ field, use, label, mask: null });

const STUDENT_FIELDS: FieldSetting[] = [
  field('identifier', 'required', 'CMS No'),
  CNIC,
  field('guardianName', 'optional', 'Father name'),
  field('departmentId', 'optional', 'Department'),
  field('programId', 'optional', 'Program'),
  field('sessionId', 'optional', 'Session'),
  field('email', 'optional', 'Email'),
  field('phone', 'optional', 'Phone'),
  field('dateOfBirth', 'optional', 'Date of birth'),
  field('validTill', 'optional', 'Valid till'),
];

const EMPLOYEE_FIELDS: FieldSetting[] = [
  field('identifier', 'required', 'Employee ID'),
  CNIC,
  field('designation', 'optional', 'Designation'),
  field('departmentId', 'optional', 'Department'),
  field('email', 'optional', 'Email'),
  field('phone', 'optional', 'Phone'),
  field('address', 'optional', 'Address'),
  field('issueDate', 'optional', 'Issue date'),
  field('validTill', 'optional', 'Valid till'),
  field('notes', 'optional', 'Remarks'),
];

/** Students and employees, as a start. Only when there are no types yet. */
export async function seedPersonTypes(prisma: PrismaClient): Promise<void> {
  if ((await prisma.personType.count()) > 0) return;
  const types: Prisma.PersonTypeCreateInput[] = [
    {
      key: 'students',
      name: 'Student',
      pluralName: 'Students',
      fields: STUDENT_FIELDS,
    },
    {
      key: 'employees',
      name: 'Employee',
      pluralName: 'Employees',
      fields: EMPLOYEE_FIELDS,
    },
  ];
  for (const data of types) await prisma.personType.create({ data });
}
