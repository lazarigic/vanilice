import {build} from 'esbuild';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {languages} from './src/languages/index.js';

const {version} = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8'));
const shared = {entryPoints: ['src/index.js'], bundle: true, minify: true, target: ['chrome109', 'firefox115', 'safari16'], legalComments: 'none',
  banner: {js: `/*! Vanilice ${version}, MIT */`}};
await Promise.all([
  build({...shared, format: 'iife', globalName: 'Vanilice', outfile: 'dist/vanilice.js'}),
  build({...shared, format: 'esm', outfile: 'dist/vanilice.mjs'}),
  // The landing page, served by GitHub Pages from docs/.
  build({...shared, entryPoints: ['site/main.js'], format: 'esm', outfile: 'docs/site.js'}),
]);
// One small file per language, so a site carries only what it uses. English is inside.
mkdirSync('dist', {recursive: true});
for (const [tag, words] of Object.entries(languages)) if (tag !== 'en') {
  const [note, data] = [`/*! Vanilice ${version}, words for ${tag}, MIT */`, JSON.stringify(words)];
  writeFileSync(`dist/vanilice.${tag}.js`, `${note}\n(window.VaniliceWords = window.VaniliceWords || {})[${JSON.stringify(tag)}] = ${data};\n`);
  writeFileSync(`dist/vanilice.${tag}.mjs`, `${note}\nexport default ${data};\n`);
}
