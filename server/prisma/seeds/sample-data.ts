import type { PrismaClient } from '../../generated/prisma/client';

/** [name, code] */
const DEPARTMENTS = [
  ['Dept. of Computing & Innovation', 'DCI'],
  [
    'Riphah College of Rehabilitation & Allied Health Sciences (RCRAHS)',
    'RCRAHS',
  ],
  ['Riphah School of Leadership (RSL)', 'RSL'],
  ['Riphah Institute of Pharmaceutical Sciences (RIPS)', 'RIPS'],
  ['Dept. of English Linguistics and Literature', 'DELL'],
  ['Dept. of Urdu', 'DU'],
  ['Riphah College of Nursing (RCN)', 'RCN'],
  ['Directorate of Student Affairs', 'DOSA'],
  ['Examination Department', 'EXAM'],
  ['Information Services Department', 'ISD'],
  ['Management and leadership department', 'MLD'],
  ['Marketing Department', 'MKT'],
] as const;

/** [name, code, level] */
const PROGRAMS = [
  ['Bachelor of Science in Artificial Intelligence (BSAI)', 'BSAI', 'Bachelor'],
  ['Bachelor of Science in Computer Science (BSCS)', 'BSCS', 'Bachelor'],
  [
    'Bachelor of Science in Medical Laboratory Technology (BSMLT)',
    'BSMLT',
    'Bachelor',
  ],
  ['Bachelor of Science in Digital Marketing (BSDM)', 'BSDM', 'Bachelor'],
  ['Bachelor of Science in Nursing (BSN)', 'BSN', 'Bachelor'],
  [
    'Bachelor of Science in Food Science & Technology (BSFST)',
    'BSFST',
    'Bachelor',
  ],
  ['Bachelor of Science in English (BSEng)', 'BSENG', 'Bachelor'],
  [
    'Bachelor of Science in Graphics & Visualization (BSGV)',
    'BSGV',
    'Bachelor',
  ],
  [
    'Bachelor of Science in Health Nutrition & Dietetics (BSHND)',
    'BSHND',
    'Bachelor',
  ],
  ['Bachelor of Science in Software Engineering (BSSE)', 'BSSE', 'Bachelor'],
  ['Bachelor of Science in Information Technology (BSIT)', 'BSIT', 'Bachelor'],
  ['Bachelor of Business Administration (BBA)', 'BBA', 'Bachelor'],
  ['Community Midwifery (CMW)', 'CMW', 'Certificate'],
  ['Lady Health Visitor (LHV)', 'LHV', 'Certificate'],
  ['Doctor of Pharmacy (PharmD)', 'PHARMD', 'Doctorate'],
  ['Doctor of Physical Therapy (DPT)', 'DPT', 'Doctorate'],
  ['Master of Philosophy in English (MPhil English)', 'MPHIL-ENG', 'Master'],
  ['Master of Philosophy in Urdu (MPhil Urdu)', 'MPHIL-URD', 'Master'],
  [
    'Master of Science in Management Science (MS Management Science)',
    'MS-MGMT',
    'Master',
  ],
  ['Master of Business Administration (MBA)', 'MBA', 'Master'],
] as const;

const SESSIONS = [
  '2023-2027',
  '2023-2028',
  '2024-2026',
  '2024-2027',
  '2024-2028',
  '2024-2029',
  '2025-2027',
  '2025-2029',
  '2025-2030',
  '2026-2028',
  '2026-2030',
  '2026-2031',
];

/** Adds example lists from a real campus. Entries that exist are left alone. */
export async function seedSampleData(prisma: PrismaClient): Promise<void> {
  await prisma.department.createMany({
    data: DEPARTMENTS.map(([name, code]) => ({ name, code })),
    skipDuplicates: true,
  });
  await prisma.programLevel.createMany({
    data: [...new Set(PROGRAMS.map(([, , level]) => level))].map((name) => ({
      name,
    })),
    skipDuplicates: true,
  });
  const levels = await prisma.programLevel.findMany();
  const levelIds = new Map(levels.map(({ id, name }) => [name, id]));
  await prisma.program.createMany({
    data: PROGRAMS.map(([name, code, level]) => ({
      name,
      code,
      levelId: levelIds.get(level)!,
    })),
    skipDuplicates: true,
  });
  await prisma.academicSession.createMany({
    data: SESSIONS.map((name) => ({ name })),
    skipDuplicates: true,
  });
}
