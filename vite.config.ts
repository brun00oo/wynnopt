import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function readDbVersion(): string {
  try {
    const raw = fs.readFileSync(
      path.resolve(process.cwd(), 'public', 'data', 'wynn-db.json'),
      'utf8'
    );
    const parsed = JSON.parse(raw);
    return parsed?.meta?.syncedAt || String(Date.now());
  } catch {
    return String(Date.now());
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  define: {
    __WYNN_DB_VERSION__: JSON.stringify(readDbVersion()),
  },
  worker: {
    format: 'es',
  },
  build: {
    target: 'es2022',
  },
});
