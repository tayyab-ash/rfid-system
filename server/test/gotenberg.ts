/** Set by global-setup.ts. Tests that need real PDFs are skipped otherwise. */
export const isGotenbergUp =
  // eslint-disable-next-line no-restricted-syntax -- set by the test setup
  process.env.GOTENBERG_IS_UP === 'true';
