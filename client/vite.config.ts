import path from 'node:path';
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  plugins: [react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss()],
  // The API only accepts requests from this origin; see CORS_ORIGINS
  server: { port: 5175, strictPort: true },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    testTimeout: 15_000,
    // Same origin as the jsdom page, so requests skip CORS checks
    env: { VITE_API_URL: 'http://localhost:3000' },
  },
});
