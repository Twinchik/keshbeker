import { copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const appFiles = [
  'css/style.css',
  ...['config', 'metrics', 'data', 'wallet', 'photo', 'scan', 'shops', 'editor', 'theme', 'install', 'onboarding', 'account'].map(name => `js/${name}.js`),
  ...[180, 192, 512].map(size => `icons/icon-${size}.png`),
  'ocr/eng.traineddata', 'ocr/rus.traineddata',
];

const vendor = [
  ['@supabase/supabase-js/dist/umd/supabase.js', 'vendor/supabase.js'],
  ['tesseract.js/dist/tesseract.min.js', 'vendor/tesseract/tesseract.min.js'],
  ['tesseract.js/dist/worker.min.js', 'vendor/tesseract/worker.min.js'],
  ...['', '-lstm', '-simd', '-simd-lstm'].flatMap(suffix => ['.wasm.js', '.wasm']
    .map(ext => [`tesseract.js-core/tesseract-core${suffix}${ext}`, `vendor/tesseract/core/tesseract-core${suffix}${ext}`])),
];

export function assertPublicConfig(source) {
  const match = source.match(/^\s*key:\s*"([^"]+)"/m);
  const key = match?.[1] ?? '';
  if (/^sb_publishable_[\w-]+$/.test(key)) return;
  const segments = key.split('.');
  if (segments.length === 3) {
    let payload;    try { payload = JSON.parse(Buffer.from(segments[1], 'base64url')); } catch { payload = null; }
    if (payload?.role === 'anon') return;
  }
  throw new Error('Мобильная сборка требует публичный ключ Supabase.');
}

function replaceRequired(source, search, value) {
  if (!source.includes(search)) throw new Error('В index.html изменились подключения ресурсов.');
  return source.replace(search, value);
}

export async function prepareWeb(destination = path.join(root, 'mobile/dist')) {
  const staging = destination + '.building';
  const packages = path.join(root, 'node_modules');
  const copy = async (source, to) => {
    const output = path.join(staging, to);
    await mkdir(path.dirname(output), { recursive: true });
    await copyFile(source, output);
  };
  await rm(staging, { recursive: true, force: true });
  await mkdir(staging, { recursive: true });
  try {
    assertPublicConfig(await readFile(path.join(root, 'js/config.js'), 'utf8'));
    for (const file of appFiles) await copy(path.join(root, file), file);
    for (const [from, to] of vendor) await copy(path.join(packages, from), to);
    for (const name of ['@supabase/supabase-js', 'tesseract.js', 'tesseract.js-core', '@fontsource/unbounded', '@fontsource/onest', '@capacitor/core', '@capacitor/app', '@capacitor/ios', '@capacitor/android']) {
      await copy(path.join(packages, name, name === 'tesseract.js' ? 'LICENSE.md' : 'LICENSE'), `licenses/${name.replaceAll('/', '-')}.txt`);
    }
    await writeFile(path.join(staging, 'licenses/ocr-models.txt'), 'Models: https://github.com/tesseract-ocr/tessdata_fast\nApache-2.0. See tesseract.js-core.txt for the license text.\n');
    let fonts = '';
    for (const [family, weights] of [['unbounded', [500, 700]], ['onest', [400, 500, 600, 700]]]) {
      for (const weight of weights) {
        const from = path.join(packages, '@fontsource', family);
        const css = await readFile(path.join(from, `${weight}.css`), 'utf8');
        const files = [...css.matchAll(/url\(\.\/files\/([\w.-]+)\)/g)].map(match => match[1]);
        for (const file of new Set(files)) await copy(path.join(from, 'files', file), `vendor/fonts/${file}`);
        fonts += css.replaceAll('./files/', './') + '\n';
      }
    }
    await writeFile(path.join(staging, 'vendor/fonts/fonts.css'), fonts);
    let html = await readFile(path.join(root, 'index.html'), 'utf8');
    html = replaceRequired(html, '<link rel="manifest" href="manifest.webmanifest">', '<script src="vendor/bridge.js"></script>');
    html = html.replace(/<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">\n/, '');
    html = html.replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/[^"]+">/, '<link rel="stylesheet" href="vendor/fonts/fonts.css">');
    html = replaceRequired(html, 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js', 'vendor/supabase.js');
    if (/https?:\/\//.test(html)) throw new Error('В мобильном HTML осталась внешняя ссылка.');
    await build({ entryPoints: [path.join(root, 'mobile/bridge.mjs')], outfile: path.join(staging, 'vendor/bridge.js'), bundle: true, legalComments: 'eof', minify: true, format: 'iife' });
    await writeFile(path.join(staging, 'index.html'), html);
    await rm(destination, { recursive: true, force: true });
    await rename(staging, destination);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await prepareWeb();
  console.log('mobile/dist готов.');
}
