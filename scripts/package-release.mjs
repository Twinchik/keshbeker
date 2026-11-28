import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { appFiles, assertPublicConfig, root } from './build-web.mjs';
import { parseVersion, planRelease, releaseNotes } from './release-plan.mjs';

const textExtensions = /\.(?:html|css|js|json|webmanifest|txt)$/i;
const forbiddenPath = /(?:^|\/)(?:\.env[^/]*|\.git[^/]*|node_modules|tests|\.codex|\.agents)(?:\/|$)|\.(?:jks|keystore|p12|pfx|pem|key)$/i;
const secret = /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----|\bsb_secret_[\w-]+|\bgh[pousr]_[A-Za-z0-9]{20,}|\bgithub_pat_[\w]{20,}|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/;

export async function checkAssets(directory) {
  for (const entry of await readdir(directory, { recursive: true, withFileTypes: true })) {
    const file = path.join(entry.parentPath, entry.name);
    const relative = path.relative(directory, file);
    if ((!entry.isFile() && !entry.isDirectory()) || forbiddenPath.test(relative)) {
      throw new Error(`Недопустимый путь в сборочных ресурсах: ${relative}`);
    }
    if (!entry.isFile() || !textExtensions.test(relative)) continue;
    const source = await readFile(file, 'utf8');
    if (secret.test(source) || [...source.matchAll(/\beyJ[\w-]+\.([\w-]+)\.[\w-]+/g)]
      .some(([, payload]) => /"role"\s*:\s*"service_role"/.test(Buffer.from(payload, 'base64url').toString()))) {
      throw new Error(`Обнаружен возможный секрет в ${relative}`);
    }
    if (relative === 'js/config.js') assertPublicConfig(source);
  }
}

export async function packageSite(directory, { version, commit, buildNumber, repository }) {
  parseVersion(version);
  if (!/^[a-f0-9]{40}$/.test(commit) || !/^[\w.-]+\/[\w.-]+$/.test(repository)) throw new Error('Некорректный коммит или репозиторий.');
  await mkdir(directory, { recursive: true });
  if ((await readdir(directory)).length) throw new Error('Каталог веб-пакета должен быть пустым.');
  const files = ['index.html', 'manifest.webmanifest', 'sw.js', ...appFiles];
  for (const file of files) {
    const destination = path.join(directory, file);
    await mkdir(path.dirname(destination), { recursive: true });
    await cp(path.join(root, file), destination, { errorOnExist: true, force: false });
  }
  const html = await readFile(path.join(directory, 'index.html'), 'utf8');
  const pinned = html.replace(/((?:src|href)="(?:css|js)\/[^"?]+)(?:\?[^"]*)?"/g, `$1?v=${commit}"`);
  await writeFile(path.join(directory, 'index.html'), pinned);
  const assets = ['index.html', 'manifest.webmanifest', ...appFiles.filter(file => !file.startsWith('ocr/'))
    .map(file => /^(css|js)\//.test(file) ? file + '?v=' + commit : file)];
  const worker = await readFile(path.join(directory, 'sw.js'), 'utf8');
  await writeFile(path.join(directory, 'sw.js'), `self.KESHBEKER_RELEASE = ${JSON.stringify({ commit, assets })};\n${worker}`);
  const releaseUrl = `https://github.com/${repository}/releases/tag/v${version}`;
  const androidApkUrl = `https://github.com/${repository}/releases/download/v${version}/Keshbecker-v${version}.apk`;
  const releaseDate = new Date(process.env.RELEASE_DATE ?? Date.now()).toISOString();
  await writeFile(path.join(directory, 'release.json'), JSON.stringify({ version, releaseDate, commit, buildNumber, releaseUrl, androidApkUrl }, null, 2) + '\n');
  await checkAssets(directory);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [, , operation, directory] = process.argv;
  if (operation === 'check' && directory) {
    await checkAssets(path.resolve(directory));
  } else if (operation === 'package' && directory) {
    const plan = planRelease({ before: process.env.RELEASE_BEFORE, override: process.env.RELEASE_OVERRIDE || '' });
    if (plan.version !== process.env.KESHBEKER_VERSION || !plan.version) throw new Error('План релиза изменился.');
    await packageSite(path.resolve(directory), { ...plan, repository: process.env.GITHUB_REPOSITORY });
    await writeFile(path.resolve(directory, '..', 'release-notes.md'), releaseNotes(plan.changes, plan));
  } else {
    throw new Error('Использование: package-release.mjs check|package DIRECTORY');
  }
}
