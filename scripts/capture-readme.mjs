import { chromium } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { demoInitializer, demoQueries, mockSupabase } from '../tests/fixtures/readme-demo.mjs';

const input = path.resolve('mobile/dist');
const output = path.resolve('docs/assets/screenshots');
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const origin = 'http://demo.test';

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: process.env.KESHBEKER_BROWSER_CHANNEL || undefined });
try {
  const page = await browser.newPage({ viewport: { width: 414, height: 850 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await page.addInitScript(demoInitializer());
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/vendor/supabase.js') return route.fulfill({ contentType: types['.js'], body: mockSupabase });
    const file = path.resolve(input, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(input + path.sep)) return route.abort();
    return route.fulfill({ body: await readFile(file), contentType: types[path.extname(file)] ?? 'application/octet-stream' });
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const capture = name => page.screenshot({ path: path.join(output, name + '.png'), animations: 'disabled' });
  const query = page.locator('#q');
  await page.goto(origin);
  await page.locator('#splash').waitFor({ state: 'hidden' });
  await page.evaluate(() => document.fonts.ready);
  if (await page.locator('#wallet [data-card]').count() !== 3) throw new Error('Expected three demo cards');
  await capture('wallet-light');
  await page.evaluate(() => globalThis.setTheme('dark'));
  await capture('wallet-dark');
  await page.evaluate(() => globalThis.setTheme('light'));
  await query.fill('Супер');
  await page.getByRole('option').first().waitFor();
  await capture('search');
  await query.fill(demoQueries[0]);
  await query.blur();
  await page.locator('#suggest').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.querySelector('#answerBox .pct')?.textContent === '7%');
  await capture('search-results');
  await page.locator('#answerBox button').click();
  await page.locator('[data-edit]').click();
  await page.locator('#edForm').waitFor();
  await capture('card-editor');
  await page.locator('#edCancel').click();
  await page.locator('[data-view=shops]').click();
  await page.locator('.lcard').first().waitFor();
  await capture('loyalty');
  if (errors.length) throw new Error(errors.join('\n'));
} finally {
  await browser.close();
}
