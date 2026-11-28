import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const appPath = /^(?:index\.html$|sw\.js$|manifest\.webmanifest$|(?:css|js|icons|ocr|mobile)\/|package(?:-lock)?\.json$|scripts\/(?:build-web\.mjs|build-(?:android|ios)\.sh|package-release\.mjs)$)/;
const titles = ['Новые возможности', 'Улучшения', 'Исправления', 'Технические изменения'];

export function parseVersion(version) {
  if (!versionPattern.test(version)) throw new Error('Ожидается версия X.Y.Z.');
  const numbers = version.split('.').map(Number);
  if (!numbers.every(Number.isSafeInteger)) throw new Error('Компонент версии слишком велик.');
  return numbers;
}

export function compareVersions(a, b) {
  const right = parseVersion(b);
  return parseVersion(a).reduce((order, value, index) => order || Math.sign(value - right[index]), 0);
}

export function describeChange(message, files) {
  const subject = message.split('\n', 1)[0];
  const conventional = /^([a-z]+)(?:\([^)]*\))?(!)?:\s+(.+)$/.exec(subject);
  const [, type, breaking, description] = conventional ?? [];
  const affectsApp = files.some(file => appPath.test(file));
  const bump = !affectsApp ? 0 : breaking || /^BREAKING[ -]CHANGE:\s+\S/m.test(message) ? 3 : type === 'feat' ? 2 : type === 'fix' ? 1 : 0;
  const section = !affectsApp ? 3 : type === 'feat' ? 0 : type === 'fix' ? 2 : type === 'perf' || type === 'refactor' ? 1 : 3;
  return { bump, section, description: description ?? subject };
}

export function nextVersion(base, changes, override = '') {
  const bump = Math.max(0, ...changes.map(change => change.bump));
  const numbers = parseVersion(base);
  if (bump) {
    const index = 3 - bump;
    numbers[index]++;
    numbers.fill(0, index + 1);
  }
  const minimum = numbers.join('.');
  if (!override) return bump ? minimum : '';
  if (compareVersions(override, base) <= 0 || compareVersions(override, minimum) < 0) {
    throw new Error(`Ручная версия должна быть выше ${base} и не ниже ${minimum}.`);
  }
  return override;
}

export function releaseNotes(changes, { commit, buildNumber }) {
  const clean = value => value.replace(/[<>&`\[\]@]/g, character => ({
    '<': '&lt;', '>': '&gt;', '&': '&amp;', '`': '&#96;', '[': '&#91;', ']': '&#93;', '@': '&#64;',
  })[character]);
  const groups = titles.map((title, index) => {
    const items = changes.filter(change => change.section === index);
    return `## ${title}\n\n${items.length ? items.map(change => `- ${clean(change.description)}`).join('\n') : '—'}`;
  });
  return [`Коммит: \`${commit}\` · Номер сборки: \`${buildNumber}\``, ...groups,
    '## Известные ограничения\n\n- iOS ZIP предназначен для Simulator. Для физического iPhone используйте Xcode и Personal Team.\n- Для мобильных ссылок входа и восстановления пароля требуется настройка Supabase.'].join('\n\n') + '\n';
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }).trim();
}

function changedFiles(commit) {
  return git('diff-tree', '--root', '--first-parent', '-m', '-r', '--no-renames', '--no-commit-id', '--name-only', '-z', commit).split('\0');
}

export function planRelease({ before = '', override = '' } = {}) {
  const commit = git('rev-parse', 'HEAD');
  const firstParents = new Set(git('rev-list', '--first-parent', commit).split('\n'));
  const tags = git('tag', '--merged', commit).split('\n')
    .filter(tag => tag.startsWith('v') && versionPattern.test(tag.slice(1)) && firstParents.has(git('rev-list', '-1', tag)))
    .sort((a, b) => compareVersions(b.slice(1), a.slice(1)));
  if (tags.some(tag => git('rev-list', '-1', tag) === commit)) return { commit, version: '' };
  const previous = tags[0];
  // Keep unreleased changes even when GitHub drops an older queued run.
  const bootstrap = '19c593e89db4c54fb6d3e0adae6fda6d787ad42c';
  let start = previous;
  if (!start && firstParents.has(bootstrap)) {
    start = bootstrap;
  }
  if (!start && /^[a-f0-9]{40}$/.test(before) && !/^0+$/.test(before)) {
    if (git('merge-base', before, commit) !== before) throw new Error('Релизы требуют линейного продвижения main без force push.');
    start = before;
  }
  // With no tag or push boundary, inspect the current merge against its first parent.
  if (!start && firstParents.size > 1) start = commit + '^';
  const range = start ? start + '..' + commit : commit;
  const changes = git('log', '--format=%H', range).split('\n').filter(Boolean).flatMap(hash => {
    const message = git('show', '-s', '--format=%B', hash);
    const merge = git('show', '-s', '--format=%P', hash).includes(' ');
    return merge && !/^[a-z]+(?:\([^)]*\))?!?:\s/.test(message) ? [] : [describeChange(message, changedFiles(hash))];
  });
  const version = nextVersion(previous?.slice(1) ?? '1.0.0', changes, override);
  if (version && git('tag', '--list', 'v' + version)) throw new Error('Тег выбранной версии уже занят.');
  const buildNumber = firstParents.size;
  if (buildNumber < 2 || buildNumber > 2100000000) throw new Error('Номер сборки вне допустимого диапазона.');
  return { version, commit, buildNumber, changes };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv[2] === 'preview') {
    const before = process.env.RELEASE_BEFORE;
    const initial = !/^[a-f0-9]{40}$/.test(before ?? '') || /^0+$/.test(before);
    const files = initial ? git('ls-files', '-z') : git('diff', '--no-renames', '--name-only', '-z', before, 'HEAD');
    appendFileSync(process.env.GITHUB_OUTPUT, `build=${files.split('\0').some(file => appPath.test(file))}\n`);
    process.exit(0);
  }
  const plan = planRelease({ before: process.env.RELEASE_BEFORE, override: process.env.RELEASE_OVERRIDE || '' });
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `version=${plan.version}\ncommit=${plan.commit}\nbuild_number=${plan.buildNumber ?? ''}\n`);
  } else {
    console.log(JSON.stringify(plan, null, 2));
  }
}
