import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { appFiles, assertPublicConfig, prepareWeb, root } from '../../scripts/build-web.mjs';
import capacitorConfig from '../../mobile/capacitor.config.ts';
import { parseNativeAuthLink } from '../../mobile/auth-link.mjs';

// @covers scripts/build-web.mjs#prepareWeb
it('packages the original resources deterministically in an isolated allowlist', async () => {
  const temp = await mkdtemp(path.join(tmpdir(), 'keshbeker-dist-'));
  const output = path.join(temp, 'dist');
  try {
    await prepareWeb(output);
    const html = await readFile(path.join(output, 'index.html'), 'utf8');
    expect(html).not.toMatch(/https?:\/\/|manifest\.webmanifest/);
    for (const [, ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const file = ref.split('?')[0];
      expect((await readFile(path.join(output, file))).length).toBeGreaterThan(0);
    }
    for (const file of appFiles) {
      const built = await readFile(path.join(output, file));
      const original = await readFile(path.join(root, file));
      expect(built.equals(original), file).toBe(true);
    }
    const files = await readdir(output, { recursive: true });
    expect(files).toEqual(expect.arrayContaining([
      'vendor/tesseract/worker.min.js',
      'vendor/tesseract/core/tesseract-core-lstm.wasm',
      'vendor/fonts/fonts.css',
      'licenses/tesseract.js.txt',
    ]));
    expect(files).not.toContain('vendor/supabase.js');
    expect(html).not.toContain('authForm');
    expect(files.every(file => /^(index\.html$|(css|icons|js|ocr|licenses|vendor)(\/|$))/.test(file))).toBe(true);
    const bridge = await readFile(path.join(output, 'vendor/bridge.js'), 'utf8');
    await writeFile(path.join(output, '.env'), 'SYNTHETIC=hidden');
    await prepareWeb(output);
    expect((await readdir(output, { recursive: true })).sort()).toEqual(files.sort());
    expect(await readFile(path.join(output, 'vendor/bridge.js'), 'utf8')).toBe(bridge);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

it('rejects private keys and recognizes anon and publishable keys', () => {
  const token = role => 'header.' + Buffer.from(JSON.stringify({ role })).toString('base64url') + '.signature';
  expect(() => assertPublicConfig(` key: "${token('service_role')}"`)).toThrow(/публичный ключ/);
  expect(() => assertPublicConfig(' key: "sb_secret_example"')).toThrow(/публичный ключ/);
  expect(() => assertPublicConfig(` key: "${token('anon')}"`)).not.toThrow();
  expect(() => assertPublicConfig(' key: "sb_publishable_example"')).not.toThrow();
});

// @covers mobile/auth-link.mjs#parseNativeAuthLink
it('accepts only a single PKCE code on an expected native link', () => {
  expect(parseNativeAuthLink('keshbeker://auth?code=test-01')).toEqual({ code: 'test-01', recovery: false });
  expect(parseNativeAuthLink('keshbeker://auth/recovery?code=test-02')).toEqual({ code: 'test-02', recovery: true });
  for (const invalid of ['https://auth?code=ok', 'keshbeker://OTHER?code=ok', 'keshbeker://auth?code=a&code=b', 'keshbeker://auth?code=%0A', 'keshbeker://auth#access_token=x']) {
    expect(parseNativeAuthLink(invalid)).toBeNull();
  }
});

it('targets the bundled site and preserves the Android and iOS application identifier', () => {
  expect(capacitorConfig).toMatchObject({ appId: 'dev.keshbeker.preview', webDir: 'dist' });
  expect(capacitorConfig.server).toBeUndefined();
});
