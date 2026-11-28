import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';

const workflow = name => readFile(new URL(`../../.github/workflows/${name}.yml`, import.meta.url), 'utf8');
const releaseKeys = /ANDROID_(?:KEYSTORE_(?:BASE64|PASSWORD)|KEY_(?:ALIAS|PASSWORD))/g;

it('runs checks on feature pushes and PRs, and calls debug preview only after checks on develop pushes', async () => {
  const ci = await workflow('ci');
  const preview = await workflow('android-build');
  expect(ci).toMatch(/^  pull_request:\n    branches: \[develop, main\]/m);
  expect(ci).toMatch(/^  push:\n    branches: \[develop, 'feature\/\*\*', 'fix\/\*\*'\]/m);
  expect(ci).toMatch(/android-preview:\n    needs: checks\n    if: github\.event_name == 'push' && github\.ref == 'refs\/heads\/develop'\n    uses: \.\/\.github\/workflows\/android-build\.yml/);
  expect(ci).not.toMatch(releaseKeys);
  expect(preview).not.toMatch(releaseKeys);
  expect(preview).not.toMatch(/environment:|release-android|KESHBEKER_ANDROID_RELEASE|bundleRelease/);
  expect(preview).toMatch(/name: keshbeker-android-preview\n\s+path: mobile\/artifacts\/keshbeker-preview\.apk/);
});

it('binds release signing only to the versioned main Android job and shares SDK setup', async () => {
  const release = await workflow('release');
  const preview = await workflow('android-build');
  const androidJob = release.split(/^  android:\n/m)[1]?.split(/^  ios:\n/m)[0] ?? '';
  expect(release).toMatch(/^  push:\n    branches: \[main\]/m);
  expect(release).toMatch(/^  plan:\n    if: github\.ref == 'refs\/heads\/main'/m);
  expect(androidJob).toMatch(/^    if: github\.ref == 'refs\/heads\/main' && needs\.plan\.outputs\.version != ''$/m);
  expect(androidJob).toMatch(/^    environment: android-release$/m);
  expect(androidJob).toContain('Check release signing configuration');
  expect(androidJob.match(releaseKeys)).toEqual(expect.arrayContaining([
    'ANDROID_KEYSTORE_BASE64', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD',
  ]));
  expect(release.match(/environment: android-release/g)).toHaveLength(1);
  expect(release.replace(androidJob, '')).not.toMatch(releaseKeys);
  for (const job of [androidJob, preview]) expect(job).toContain('uses: ./.github/actions/setup-android-build');
  const setup = await readFile(new URL('../../.github/actions/setup-android-build/action.yml', import.meta.url), 'utf8');
  const order = ['actions/setup-java@v5', 'android-actions/setup-android@v4', 'sdkmanager --version', 'gradle/actions/setup-gradle@v5'];
  const offsets = order.map(step => setup.indexOf(step));
  expect(offsets.every((offset, i) => offset >= 0 && (!i || offset > offsets[i - 1]))).toBe(true);
  expect(setup).toContain("accept-android-sdk-licenses: 'true'");
  expect(setup).toContain("packages: 'platform-tools platforms;android-36 build-tools;36.0.0'");
});
