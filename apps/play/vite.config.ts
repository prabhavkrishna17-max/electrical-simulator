import { copyFileSync, mkdirSync } from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The game is one self-contained HTML file: easy to host, share and open offline.
// The planner also needs the Python runtime. A copy goes beside the page in py/; without it the page uses the public copy.
const PYTHON = ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'];
export default defineConfig({
  base: './',
  plugins: [viteSingleFile(), { name: 'python', closeBundle() { mkdirSync('dist/py', { recursive: true }); for (const f of PYTHON) copyFileSync(`node_modules/pyodide/${f}`, `dist/py/${f}`); } }],
  server: { fs: { allow: ['../..'] } },
  build: { target: 'es2022', assetsInlineLimit: 1e8, chunkSizeWarningLimit: 1500 },
});
