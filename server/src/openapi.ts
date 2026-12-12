import { writeFileSync } from 'node:fs';
import { createApiDocument, createApp } from './bootstrap';

/** Writes openapi.json, which the client's types are generated from. */
async function main(): Promise<void> {
  const app = await createApp();
  writeFileSync(
    'openapi.json',
    `${JSON.stringify(createApiDocument(app), null, 2)}\n`,
  );
  await app.close();
}
void main();
