import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const dist = path.resolve('mobile/dist');
const types = { '.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.png':'image/png', '.wasm':'application/wasm', '.woff2':'font/woff2' };

test('bundled UI enters guest mode, keeps a card and runs OCR with an offline worker', async ({ page, context }) => {
  await page.clock.install({ time: new Date('2026-11-15T12:00:00Z') });
  const unexpected = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://keshbeker.test') {
      unexpected.push(url.hostname);
      return route.abort();
    }
    const file = path.resolve(dist, '.' + url.pathname + (url.pathname === '/' ? 'index.html' : ''));
    if (!file.startsWith(dist + path.sep)) return route.abort();
    if (url.pathname === '/vendor/supabase.js') {
      return route.fulfill({
        contentType: types['.js'],
        body: 'window.supabase={createClient:()=>({auth:{onAuthStateChange(){},getSession:async()=>({data:{session:null}})}})};',
      });
    }
    try {
      return await route.fulfill({ body: await readFile(file), contentType: types[path.extname(file)] ?? 'application/octet-stream' });
    } catch {
      return route.fulfill({ status: 404 });
    }
  });
  await page.addInitScript(() => {
    for (const name of ['welcomed', 'tour-done', 'first-card-done', 'guided', 'toured', 'guide-auto']) localStorage.setItem('cashbacker-' + name, '1');
  });
  await page.goto('http://keshbeker.test/');
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.locator('#addBtn').click();
  await page.locator('#edBank').fill('Учебный банк');
  await page.locator('#edN0').focus();
  await page.clock.runFor(50);
  await expect(page.locator('#edN0')).toBeFocused();
  await page.clock.resume();
  await page.locator('#edN0').fill('Аптеки');
  await page.locator('#edP0').fill('7');
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.locator('#edForm')).toBeHidden();
  await page.reload();
  await page.locator('#q').fill('Аптеки');
  await expect(page.locator('#answerBox')).toContainText('Учебный банк');
  await expect(page.locator('#answerBox')).toContainText('7%');
  await expect(page.locator('[data-install]').first()).toBeHidden();

  await page.locator("#q").blur();
  await expect(page.locator("#suggest")).toBeHidden();
  await page.locator('#answerBox button').click();
  await page.locator('[data-edit]').click();
  await page.locator('#edP0').fill('8');
  await page.locator('#edForm button[type=submit]').click();
  await page.locator('#q').fill('Аптеки');
  await expect(page.locator('#answerBox')).toContainText('8%');

  await page.locator('[data-view=shops]').click();
  await page.locator('#addBtn').click();
  await page.locator('#shName').fill('Учебный магазин');
  await page.locator('#shP').fill('6');
  await page.locator('#shForm button[type=submit]').click();
  await expect(page.locator('.lcard')).toContainText('6%');
  await page.evaluate(() => globalThis.setTheme('dark'));
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  const [rus, eng] = await page.evaluate(async () => {
    async function scan(text) {
      const image = document.createElement('canvas');
      image.width = 1060;
      image.height = 420;
      const c = image.getContext('2d');
      c.fillStyle = '#fff'; c.fillRect(0,0,image.width,image.height);
      c.fillStyle = '#000'; c.font = 'bold 90px Arial';
      c.fillText(text, 44, 220);
      const blob = await new Promise(resolve => image.toBlob(resolve));
      return globalThis.scanCashback(new File([blob], 'synthetic.png', { type: 'image/png' }), () => {});
    }
    return [await scan('Аптеки 7%'), await scan('Cinema 5%')];
  });
  expect(rus.items).toEqual([{ n: 'Аптеки', p: 7 }]);
  expect(eng.items[0]?.p).toBe(5);
  expect(unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

test('wallet geometry and computed theme match the PWA with identical input', async ({ page, context }, testInfo) => {
  const original = path.resolve('.');
  const mock = 'window.supabase={createClient:()=>({auth:{onAuthStateChange(){},getSession:async()=>({data:{session:null}})}})};';
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'cdn.jsdelivr.net' || url.pathname === '/vendor/supabase.js') return route.fulfill({ body: mock, contentType: types['.js'] });
    if (url.hostname === 'fonts.googleapis.com' && url.pathname === '/css2') {
      const css = await readFile(path.join(dist, 'vendor/fonts/fonts.css'), 'utf8');
      return route.fulfill({ body: css.replaceAll('url(./', 'url(http://web.test/vendor/fonts/'), contentType: types['.css'] });
    }
    if (!['web.test', 'native.test'].includes(url.hostname)) return route.abort();
    const fromDist = url.hostname === 'native.test' || url.pathname.startsWith('/vendor/fonts/');
    const base = fromDist ? dist : original;
    const file = path.resolve(base, '.' + url.pathname + (url.pathname === '/' ? 'index.html' : ''));
    if (!file.startsWith(base + path.sep)) return route.abort();
    try { return await route.fulfill({ body: await readFile(file), contentType: types[path.extname(file)] ?? 'application/octet-stream' }); }
    catch { return route.fulfill({ status: 404 }); }
  });
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto('http://web.test');
  await page.locator('.welcome').waitFor();
  await page.locator('#splash').waitFor({ state: 'hidden' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path:testInfo.outputPath('pwa-welcome.png'), animations: 'disabled' });
  await page.clock.setFixedTime(new Date(2026, 10, 15, 12));
  await page.addInitScript(() => {
    for (const name of ['guest', 'welcomed', 'guided', 'toured', 'guide-auto']) localStorage.setItem('cashbacker-' + name, '1');
    localStorage.setItem('cashbacker-local-cards-v1', JSON.stringify([{ id:'demo', bank:'Учебный банк', style:'blue', items:[{n:'Аптеки',p:7}] }]));
  });
  const results = [];
  for (const host of ['web.test', 'native.test']) {
    await page.goto('http://' + host);
    await page.evaluate(() => document.fonts.ready);
    const wallet = page.locator('#wallet');
    await expect(wallet).toContainText('Учебный банк');
    results.push(await wallet.evaluate(node => {
      const style = getComputedStyle(node);
      const size = node.getBoundingClientRect();
      return { width: size.width, height: size.height, font: style.fontFamily, color: style.color };
    }));
    await wallet.screenshot({ path: testInfo.outputPath(host + '.png'), animations: 'disabled' });
  }
  expect(results[0]).toEqual(results[1]);
});

test('native migrates only the active account cache without an auth request', async ({ page, context }) => {
  const unexpected=[];
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!=='http://local.test'){unexpected.push(url.href);return route.abort();}
    const file=path.resolve(dist,'.'+(url.pathname==='/'?'/index.html':url.pathname));
    if(!file.startsWith(dist+path.sep))return route.abort();
    try{return await route.fulfill({body:await readFile(file),contentType:types[path.extname(file)]??'application/octet-stream'});}
    catch{return route.fulfill({status:404});}
  });
  await page.addInitScript(()=>{
    for(const key of ['welcomed','guided','toured','guide-auto'])localStorage.setItem('cashbacker-'+key,'1');
    if(localStorage.getItem('cashbacker-local-cards-v1'))return;
    const uid='12345678-1234-1234-1234-123456789abc';
    localStorage.setItem('sb-fzxhmkcrzuwothrtpflm-auth-token',JSON.stringify({user:{id:uid}}));
    localStorage.setItem('cashback-wallet-cache-v2-'+uid,JSON.stringify([{id:'one',bank:'Активная карта',items:[{n:'Аптеки',p:7}]}]));
    localStorage.setItem('cashback-wallet-cache-v2-other',JSON.stringify([{id:'two',bank:'Чужая копия',items:[]}]));
  });
  await page.goto('http://local.test/');
  await expect(page.locator('#wallet')).toContainText('Активная карта');
  await expect(page.locator('#wallet')).not.toContainText('Чужая копия');
  await expect(page.locator('#authForm')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#wallet')).toContainText('Активная карта');
  expect(unexpected).toEqual([]);
});
