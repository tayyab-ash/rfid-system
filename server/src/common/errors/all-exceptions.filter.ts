import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../../../generated/prisma/client';
import { getRequestContext } from '../request-context';
import { AppException, ERROR_CATALOG, ErrorCode } from './app.exception';

const CODE_BY_STATUS: Record<number, ErrorCode> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  429: 'RATE_LIMITED',
};

const CODE_BY_PRISMA_ERROR: Record<string, ErrorCode> = {
  P2002: 'CONFLICT', // unique constraint
  P2003: 'CONFLICT', // foreign key constraint
  P2025: 'NOT_FOUND', // record to update or delete is missing
};

/** Turns anything thrown into an AppException. Unknown errors become a 500. */
export function toAppException(error: unknown): AppException {
  if (error instanceof AppException) return error;
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return new AppException(
      CODE_BY_PRISMA_ERROR[error.code] ?? 'INTERNAL_ERROR',
    );
  }
  // body-parser and similar middleware throw plain errors carrying a status
  const status =
    error instanceof HttpException
      ? error.getStatus()
      : (error as { status?: unknown } | null)?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return new AppException(CODE_BY_STATUS[status] ?? 'BAD_REQUEST');
  }
  return new AppException('INTERNAL_ERROR');
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(error: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const exception = toAppException(error);
    if (ERROR_CATALOG[exception.code][0] >= 500) this.logger.error(error);
    if (response.headersSent) {
      response.end();
      return;
    }
    response.status(exception.getStatus()).json({
      error: {
        code: exception.code,
        message: exception.message,
        fields: exception.fields,
        requestId: getRequestContext()?.requestId,
      },
    });
  }
}
