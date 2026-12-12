import { Transform } from 'class-transformer';

const onString =
  (change: (value: string) => unknown) =>
  ({ value }: { value: unknown }): unknown =>
    typeof value === 'string' ? change(value) : value;

export const Trim = (): PropertyDecorator =>
  Transform(onString((value) => value.trim()));

export const TrimLowerCase = (): PropertyDecorator =>
  Transform(onString((value) => value.trim().toLowerCase()));

export const TrimUpperCase = (): PropertyDecorator =>
  Transform(onString((value) => value.trim().toUpperCase()));

/** For optional text: an emptied field is stored as null. */
export const TrimToNull = (): PropertyDecorator =>
  Transform(onString((value) => value.trim() || null));

/** Reads "true"/"false" from a query string. */
export const QueryBoolean = (): PropertyDecorator =>
  Transform(
    onString((value) =>
      value === 'true' ? true : value === 'false' ? false : value,
    ),
  );
