import {build} from 'esbuild';
import {readFileSync} from 'node:fs';

const {version} = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8'));
const shared = {entryPoints: ['src/index.js'], bundle: true, minify: true, target: ['chrome109', 'firefox115', 'safari16'], legalComments: 'none',
  banner: {js: `/*! Vanilice ${version}, MIT */`}};
await Promise.all([
  build({...shared, format: 'iife', globalName: 'Vanilice', outfile: 'dist/vanilice.js'}),
  build({...shared, format: 'esm', outfile: 'dist/vanilice.mjs'}),
  // The landing page, served by GitHub Pages from docs/.
  build({...shared, entryPoints: ['site/main.js'], format: 'esm', outfile: 'docs/site.js'}),
]);
