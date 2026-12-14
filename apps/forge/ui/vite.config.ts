import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const ENTRIES = ['page', 'panel', 'admin'];

/** One Custom UI resource per mode: `vite build --mode panel` builds ui/panel into static/panel. */
export default defineConfig(({ mode }) => {
  const entry = ENTRIES.includes(mode) ? mode : 'page';
  return {
    root: here(`./${entry}`),
    base: './',
    plugins: [react()],
    build: { outDir: here(`../static/${entry}`), emptyOutDir: true },
  };
});
