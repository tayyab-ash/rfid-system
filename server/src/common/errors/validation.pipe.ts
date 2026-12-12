import { ValidationPipe } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { AppException, FieldErrors } from './app.exception';

/** Flattens nested errors into `{ "address.city": ["..."] }`. */
export function toFieldErrors(
  errors: ValidationError[],
  parent = '',
): FieldErrors {
  return errors.reduce<FieldErrors>((fields, error) => {
    const path = parent ? `${parent}.${error.property}` : error.property;
    if (error.constraints) fields[path] = Object.values(error.constraints);
    return { ...fields, ...toFieldErrors(error.children ?? [], path) };
  }, {});
}

export const createValidationPipe = (): ValidationPipe =>
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors): AppException =>
      new AppException('VALIDATION_FAILED', undefined, toFieldErrors(errors)),
  });
