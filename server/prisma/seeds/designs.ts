import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { PrismaClient } from '../../generated/prisma/client';
import { StorageService } from '../../src/common/storage/storage.service';
import { importDesign } from '../../src/modules/designs/design-store';
import type { DesignKindName } from '../../src/modules/designs/dto/design.dto';

const FOLDER = join(__dirname, 'designs');
const CARD_DESIGN = 'Standard card';

async function addDesign(
  prisma: PrismaClient,
  name: string,
  kind: DesignKindName,
  file: string,
): Promise<void> {
  const imported = await importDesign(
    new StorageService(),
    kind,
    await readFile(join(FOLDER, file), 'utf8'),
  );
  await prisma.design.create({ data: { name, kind, ...imported } });
}

/** Adds designs and card types to start with, only while there are none. */
export async function seedDesigns(
  prisma: PrismaClient,
  withSamples: boolean,
): Promise<void> {
  if ((await prisma.design.count()) === 0) {
    await addDesign(prisma, CARD_DESIGN, 'CARD', 'standard-card.html');
    await addDesign(
      prisma,
      'Standard voucher',
      'VOUCHER',
      'standard-voucher.html',
    );
  }
  if ((await prisma.cardType.count()) > 0) return;

  const design = await prisma.design.findUnique({
    where: { name: CARD_DESIGN },
  });
  const cardTypes = [
    { name: 'Student ID card', personType: 'students' },
    { name: 'Employee ID card', personType: 'employees' },
    ...(withSamples
      ? [
          { name: 'Library card', personType: 'students' },
          { name: 'Laboratory card', personType: 'students' },
        ]
      : []),
  ];
  for (const { name, personType } of cardTypes) {
    const type = await prisma.personType.findUnique({
      where: { key: personType },
    });
    if (type) {
      await prisma.cardType.create({
        data: {
          name,
          personTypeId: type.id,
          designId: design?.id,
          reprintFee: withSamples ? 500 : 0,
        },
      });
    }
  }
}
