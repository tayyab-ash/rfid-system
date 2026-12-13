import { execSync } from 'node:child_process';
import './env';

/* eslint-disable no-restricted-syntax -- passed on to the test files */

export default async function globalSetup(): Promise<void> {
  execSync('npx prisma migrate deploy', { stdio: 'pipe' });
  // Tests of real PDFs are reported as skipped when Gotenberg is not running
  const url = process.env.GOTENBERG_URL!;
  const isUp = await fetch(`${url}/health`).then(
    ({ ok }) => ok,
    () => false,
  );
  process.env.GOTENBERG_IS_UP = String(isUp);
}
