// Package the same static app as a portable, offline HTML preview.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const target = process.argv[2];
if (!target) throw new Error('Usage: node scripts/preview.mjs /path/to/preview.html');
const read = (file) => readFileSync(file, 'utf8');
const data = (path, type) => 'data:' + type + ';base64,' + readFileSync(path).toString('base64');
const logo = data('assets/favicon.svg', 'image/svg+xml');
const images = {};
for (const file of readdirSync('assets/poses').filter((f) => f.endsWith('.jpg'))) {
  const path = 'assets/poses/' + file;
  images[path] = data(path, 'image/jpeg');
}
const script = execFileSync(
  process.env.ESBUILD || 'esbuild',
  [
    'js/app.js',
    '--bundle',
    '--format=iife',
    '--target=es2022',
    '--charset=utf8',
    '--define:ASHTANGA_PREVIEW=true',
  ],
  { encoding: 'utf8', maxBuffer: 4e6 },
);
const css = read('css/styles.css').replace(
  /url\(['"]?\.\.\/(assets\/fonts\/[\w-]+\.woff2)['"]?\)/g,
  (_, path) => 'url(' + data(path, 'font/woff2') + ')',
);
const html = read('index.html')
  .replace('<link rel="stylesheet" href="./css/styles.css?v=3.0.1" />', () => `<style>${css}</style>`)
  .replace(
    '<script type="module" src="./js/app.js?v=3.0.1"></script>',
    () =>
      `<script>const ASHTANGA_IMAGES=${JSON.stringify(images)};\n${script.replaceAll('</script', '<\\/script')}</script>`,
  )
  .replaceAll('./assets/favicon.svg', logo)
  .replace('</body>', () => `<!-- ${read('assets/fonts/OFL-Heebo.txt')} -->\n</body>`);
if (!html.includes('<style>') || !html.includes('const ASHTANGA_IMAGES=') || html.includes('src="./js/') || html.includes('../assets/fonts/')) {
  throw new Error('The app shell could not be inlined.');
}
writeFileSync(target, html);
