import { HttpException, HttpStatus } from '@nestjs/common';

/** Every error code the API can return, with its HTTP status and default text. */
export const ERROR_CATALOG = {
  VALIDATION_FAILED: [400, 'Some fields need your attention.'],
  BAD_REQUEST: [400, 'The request could not be processed.'],
  UNAUTHENTICATED: [401, 'Please sign in to continue.'],
  INVALID_CREDENTIALS: [401, 'Invalid email or password.'],
  OTP_INVALID: [401, 'That code is not correct.'],
  OTP_EXPIRED: [401, 'This code has expired. Please sign in again.'],
  LINK_EXPIRED: [
    400,
    'This link has expired or was already used. Ask for a new one.',
  ],
  FORBIDDEN: [403, 'You do not have access to this.'],
  ORIGIN_NOT_ALLOWED: [403, 'This request came from an untrusted origin.'],
  NOT_FOUND: [404, 'We could not find what you were looking for.'],
  CONFLICT: [409, 'This conflicts with an existing record.'],
  PAYLOAD_TOO_LARGE: [413, 'The upload is too large.'],
  RATE_LIMITED: [429, 'Too many attempts. Please wait and try again.'],
  INTERNAL_ERROR: [500, 'Something went wrong on our side.'],
  PDF_FAILED: [
    503,
    'The PDF could not be made. Check that Gotenberg is running and try again.',
  ],
  MAIL_FAILED: [503, 'We could not send the email. Please try again.'],
} as const satisfies Record<string, readonly [HttpStatus, string]>;

export type ErrorCode = keyof typeof ERROR_CATALOG;
export type FieldErrors = Record<string, string[]>;

export class AppException extends HttpException {
  constructor(
    readonly code: ErrorCode,
    message: string = ERROR_CATALOG[code][1],
    readonly fields?: FieldErrors,
  ) {
    super(message, ERROR_CATALOG[code][0]);
  }
}
