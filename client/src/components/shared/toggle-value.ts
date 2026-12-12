/** Adds or removes one value of a multiple-choice field. */
export const toggleValue = <T>(values: readonly T[], value: T, included: boolean): T[] =>
  included ? [...values, value] : values.filter((item) => item !== value);
