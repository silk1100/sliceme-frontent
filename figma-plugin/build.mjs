/* global process */
// Builds the plugin into figma-plugin/dist: code.js (document side) and
// ui.html (the panel, one self-contained file, as Figma requires).
//   node figma-plugin/build.mjs
// VITE_API_URL / VITE_SITE_URL override the production addresses.
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, 'dist');
const tmp = join(here, '.build');
const api = process.env.VITE_API_URL || 'https://sliceme-api-we8z.onrender.com/api/v1';
const site = process.env.VITE_SITE_URL || 'https://sliceme.io';

await build({
  configFile: false,
  root: join(here, 'src/ui'),
  logLevel: 'warn',
  plugins: [react()],
  define: {
    'import.meta.env.VITE_API_URL': JSON.stringify(api),
    'import.meta.env.VITE_SITE_URL': JSON.stringify(site)
  },
  build: {
    outDir: tmp,
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000, // fonts go inside the file
    cssCodeSplit: false,
    rollupOptions: {
      input: join(here, 'src/ui/main.jsx'),
      output: { format: 'iife', entryFileNames: 'ui.js', assetFileNames: 'ui.[ext]' }
    }
  }
});

const js = (await readFile(join(tmp, 'ui.js'), 'utf8')).replace(/<\/script/gi, '<\\/script');
const css = await readFile(join(tmp, 'ui.css'), 'utf8');
await mkdir(dist, { recursive: true });
await writeFile(
  join(dist, 'ui.html'),
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>SLICE</title><style>${css}</style></head><body><div id="root"></div><script>${js}</script></body></html>\n`
);
await copyFile(join(here, 'src/code.js'), join(dist, 'code.js'));
await rm(tmp, { recursive: true, force: true });
console.log(`built figma-plugin/dist (API ${api})`);
