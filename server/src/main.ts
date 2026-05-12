import 'dotenv/config';
import { bootstrap } from './bootstrap';

async function main(): Promise<void> {
  await bootstrap();
}
void main();
