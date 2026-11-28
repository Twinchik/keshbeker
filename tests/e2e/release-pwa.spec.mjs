import { test, expect } from '@playwright/test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { packageSite } from '../../scripts/package-release.mjs';

test.use({ serviceWorkers: 'allow' });

test('Pages release caches the PWA shell offline and replaces its cache on update', async ({ page, context }) => {
  const temp = await mkdtemp(path.join(tmpdir(), 'keshbeker-pwa-release-'));
  const versions = ['a'.repeat(40), 'b'.repeat(40)];
  let revision = 0;
  const contentTypes = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
  const server = createServer(async (req, res) => {
    const prefix = '/keshbeker/';
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const file = pathname.slice(prefix.length) || 'index.html';
    try {
      const bytes = await readFile(path.join(temp, versions[revision], file));
      res.writeHead(200, { 'Content-Type': contentTypes[path.extname(file)] ?? 'application/octet-stream' }).end(bytes);
    } catch {
      res.writeHead(404).end();
    }
  });

  try {
    for (const [index, commit] of versions.entries()) {
      await packageSite(path.join(temp, commit), {
        version: '1.1.' + index, commit, buildNumber: 7 + index, repository: 'example/keshbeker',
      });
    }
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const origin = 'http://127.0.0.1:' + server.address().port;
    await context.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
    await page.goto(origin + '/keshbeker/');
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const cacheKey = commit => 'keshbeker-shell-' + commit;
    expect(await page.evaluate(() => caches.keys())).toContain(cacheKey(versions[0]));
    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('link[href^="css/style.css"]')).toHaveAttribute('href', 'css/style.css?v=' + versions[0]);
    expect(await page.evaluate(() => [...document.styleSheets].some(sheet => sheet.href?.includes('css/style.css') && sheet.cssRules.length > 0))).toBe(true);
    await context.setOffline(false);
    revision = 1;
    await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
    await expect.poll(() => page.evaluate(() => caches.keys())).toEqual([cacheKey(versions[1])]);
    await page.reload();
    await expect(page.locator('link[href^="css/style.css"]')).toHaveAttribute('href', 'css/style.css?v=' + versions[1]);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await rm(temp, { recursive: true, force: true });
  }
});
