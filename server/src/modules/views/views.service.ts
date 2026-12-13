import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import type { SaveViewDto, ViewDto } from './dto/view.dto';

const MAX_VIEWS = 100;
const SELECT = { id: true, table: true, name: true, query: true };

@Injectable()
export class ViewsService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string): Promise<ViewDto[]> {
    return this.prisma.savedView.findMany({
      where: { userId },
      select: SELECT,
      orderBy: { name: 'asc' },
    });
  }

  async save(
    userId: string,
    { table, name, query }: SaveViewDto,
  ): Promise<ViewDto> {
    if (
      (await this.prisma.savedView.count({ where: { userId } })) >= MAX_VIEWS
    ) {
      throw new AppException(
        'CONFLICT',
        'You have too many saved views. Delete one first.',
      );
    }
    return this.prisma.savedView.upsert({
      where: { userId_table_name: { userId, table, name } },
      create: { userId, table, name, query },
      update: { query },
      select: SELECT,
    });
  }

  async remove(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.savedView.deleteMany({
      where: { id, userId },
    });
    if (count === 0) throw new AppException('NOT_FOUND');
  }
}
