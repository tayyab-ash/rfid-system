/** Readers differ in how they group the digits: "04:A2:1B" or "04A21B". */
export const normalizeRfid = (text: string): string =>
  text.replace(/[\s:-]/g, '').toUpperCase();
