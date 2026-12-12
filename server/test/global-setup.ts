import { execSync } from 'node:child_process';
import './env';

export default function globalSetup(): void {
  execSync('npx prisma migrate deploy', { stdio: 'pipe' });
}
