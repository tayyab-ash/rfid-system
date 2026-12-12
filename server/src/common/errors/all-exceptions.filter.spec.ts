import { NotFoundException } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client';
import { toAppException } from './all-exceptions.filter';
import { AppException } from './app.exception';

const prismaError = (code: string): Error =>
  new Prisma.PrismaClientKnownRequestError('detail', {
    code,
    clientVersion: 'test',
  });

describe('toAppException', () => {
  it.each([
    [new AppException('OTP_INVALID'), 'OTP_INVALID', 401],
    [new NotFoundException(), 'NOT_FOUND', 404],
    [prismaError('P2002'), 'CONFLICT', 409],
    [prismaError('P2025'), 'NOT_FOUND', 404],
    [prismaError('P1001'), 'INTERNAL_ERROR', 500],
    [Object.assign(new Error(), { status: 413 }), 'PAYLOAD_TOO_LARGE', 413],
    [new Error('secret detail'), 'INTERNAL_ERROR', 500],
    [null, 'INTERNAL_ERROR', 500],
  ])('maps %p to %s', (error, code, status) => {
    const result = toAppException(error);
    expect(result.code).toBe(code);
    expect(result.getStatus()).toBe(status);
    expect(result.message).not.toContain('detail');
  });
});
