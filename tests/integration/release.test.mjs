import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { devNull, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it, vi } from 'vitest';
import { checkAssets, packageSite } from '../../scripts/package-release.mjs';
import { describeChange, nextVersion, releaseNotes } from '../../scripts/release-plan.mjs';

it('applies Conventional Commits only to product changes and validates manual versions', () => {
  const fix = describeChange('fix(wallet): preserve monthly categories', ['js/wallet.js']);
  const feat = describeChange('feat: add shop', ['js/shops.js']);
  const major = describeChange('refactor: change API\n\nBREAKING CHANGE: new format', ['js/account.js']);
  const docs = describeChange('feat: add screenshot', ['README.md', 'docs/assets/ios.png']);
  expect(nextVersion('1.2.3', [fix])).toBe('1.2.4');
  expect(nextVersion('1.2.3', [fix, feat])).toBe('1.3.0');
  expect(nextVersion('1.2.3', [feat, major])).toBe('2.0.0');
  expect(nextVersion('1.2.3', [docs])).toBe('');
  expect(nextVersion('1.2.3', [docs], '1.2.4')).toBe('1.2.4');
  expect(() => nextVersion('1.2.3', [major], '1.2.4')).toThrow();
  expect(() => nextVersion('1.2.3', [], '1.02.4')).toThrow();
  expect(releaseNotes([fix], { commit: 'abc', buildNumber: 42 })).toContain('## Исправления\n\n- preserve monthly categories');
});

it('plans from the previous published tag, skips a tagged commit and increments build numbers', async () => {
  const repo = await mkdtemp(path.join(tmpdir(), 'keshbeker-release-history-'));
  const script = fileURLToPath(new URL('../../scripts/release-plan.mjs', import.meta.url));
  const runnerOutput = path.join(repo, 'runner-output');
  const workflowOutput = path.join(repo, 'workflow-output');
  const env = { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1' };
  const git = (...args) => execFileSync('git', args, { cwd: repo, env, stdio: 'pipe' }).toString().trim();
  const runPlanner = (childEnv = env) => execFileSync(process.execPath, [script], {
    cwd: repo, env: childEnv, encoding: 'utf8',
  });
  const plan = () => JSON.parse(runPlanner());
  const commit = async (file, source, subject) => {
    await writeFile(path.join(repo, file), source);
    git('add', file);
    git('commit', '-m', subject);
  };
  try {
    await writeFile(runnerOutput, '');
    vi.stubEnv('CI', 'true');
    vi.stubEnv('GITHUB_ACTIONS', 'true');
    vi.stubEnv('GITHUB_OUTPUT', runnerOutput);
    vi.stubEnv('GITHUB_REF', 'refs/pull/2/merge');
    vi.stubEnv('GITHUB_SHA', 'a'.repeat(40));
    vi.stubEnv('GITHUB_EVENT_NAME', 'pull_request');
    vi.stubEnv('RELEASE_BEFORE', 'b'.repeat(40));
    vi.stubEnv('RELEASE_OVERRIDE', '99.0.0');
    git('init', '-b', 'main');
    git('config', 'user.email', 'ci@example.invalid');
    git('config', 'user.name', 'Synthetic release test');
    await commit('index.html', 'first', 'feat: initial');
    git('tag', 'v1.0.0');
    await commit('index.html', 'second', 'fix: recovery');
    expect(plan()).toMatchObject({ version: '1.0.1', buildNumber: 2 });
    expect(runPlanner({ ...env, GITHUB_OUTPUT: workflowOutput })).toBe('');
    expect(await readFile(workflowOutput, 'utf8')).toBe(
      `version=1.0.1\ncommit=${git('rev-parse', 'HEAD')}\nbuild_number=2\n`,
    );
    git('tag', 'v1.0.1');
    expect(plan().version).toBe('');
    await commit('README.md', 'third', 'feat: documentation');
    expect(plan().version).toBe('');
    await commit('index.html', 'fourth', 'feat!: new format');
    expect(plan()).toMatchObject({ version: '2.0.0', buildNumber: 4 });
    expect(await readFile(runnerOutput, 'utf8')).toBe('');
  } finally {
    vi.unstubAllEnvs();
    await rm(repo, { recursive: true, force: true });
  }
});

it('packages versioned PWA resources, omits development files and rejects private credentials', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'keshbeker-pages-'));
  const commit = 'a'.repeat(40);
  try {
    await packageSite(dir, { version: '1.2.0', commit, buildNumber: 42, repository: 'example/keshbeker' });
    expect(await readdir(dir)).toEqual(expect.arrayContaining(['sw.js', 'manifest.webmanifest', 'release.json']));
    expect(await readFile(path.join(dir, 'index.html'), 'utf8')).toContain('js/config.js?v=' + commit);
    expect(await readFile(path.join(dir, 'sw.js'), 'utf8')).toContain('css/style.css?v=' + commit);
    expect(JSON.parse(await readFile(path.join(dir, 'release.json'), 'utf8'))).toMatchObject({
      version: '1.2.0', commit, buildNumber: 42, androidApkUrl: expect.stringContaining('v1.2.0/Keshbecker-v1.2.0.apk'),
    });
    await writeFile(path.join(dir, 'example.js'), 'const privateKey = "sb_' + 'secret_synthetic";');
    await expect(checkAssets(dir)).rejects.toThrow('example.js');
    await rm(path.join(dir, 'example.js'));
    await mkdir(path.join(dir, 'tests'));
    await expect(checkAssets(dir)).rejects.toThrow('tests');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
