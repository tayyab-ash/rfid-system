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
  build: {
    rolldownOptions: {
      // The report of slow plugins only names the React Compiler, which is
      // expected to take most of the build
      checks: { bundlerTimings: false },
      output: {
        // Libraries needed at start get files of their own: they change less
        // often than the app, so browsers keep them across releases. Libraries
        // only some pages use stay with those pages.
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/,
              priority: 30,
            },
            {
              name: 'ui',
              test: /node_modules[\\/](@base-ui|@floating-ui|lucide-react|sonner|input-otp)[\\/]/,
              priority: 20,
            },
            {
              name: 'data',
              test: /node_modules[\\/](@tanstack[\\/]query-core|@tanstack[\\/]react-query|axios|socket\.io-client|engine\.io-client|socket\.io-parser|zod|react-hook-form|@hookform)[\\/]/,
              priority: 20,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    testTimeout: 15_000,
    // Same origin as the jsdom page, so requests skip CORS checks
    env: { VITE_API_URL: 'http://localhost:3000' },
  },
});
