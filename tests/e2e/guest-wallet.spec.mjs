import { expect, test } from '@playwright/test';

test.beforeEach(async ({ context, page, baseURL }) => {
  const origin = new URL(baseURL).origin;
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin && url.pathname === '/js/config.js') {
      return route.fulfill({
        contentType: 'application/javascript',
        body: 'window.KESHBEKER_CONFIG = { url: "https://test.invalid", key: "synthetic-public-key" };',
      });
    }
    if (url.origin === origin) return route.continue();
    if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('/@supabase/supabase-js@')) {
      return route.fulfill({
        contentType: 'application/javascript',
        body: 'window.supabase = { createClient: () => ({ auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => {} } }) };',
      });
    }
    return route.abort();
  });
  await page.clock.setFixedTime(new Date(2026, 10, 15, 12));
});

test('открывает приветствие на локальной PWA', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Кешбекер/);
  await expect(page.getByRole('dialog', { name: 'Добро пожаловать' })).toBeVisible();
});

test('гость добавляет карты, ищет лучший кешбек и сохраняет его после перезагрузки', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    for (const key of ['welcomed', 'guided', 'toured', 'guide-auto']) localStorage.setItem('cashbacker-' + key, '1');
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Продолжить без входа' }).click();
  await expect(page.locator('#gate')).toBeHidden();

  for (const [bank, percent] of [['Учебный банк А', '4'], ['Учебный банк Б', '9']]) {
    await page.locator('#addBtn').click();
    await page.locator('#edBank').fill(bank);
    await page.locator('#edN0').fill('Аптеки');
    await page.locator('#edP0').fill(percent);
    await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
    await expect(page.locator('#edForm')).toBeHidden();
  }

  const search = page.getByRole('combobox', { name: 'Категория или магазин' });
  const answer = page.locator('#answerBox .answer');
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await page.reload();
    await search.fill('Аптеки');
    await expect(answer.locator('strong')).toHaveText('Учебный банк Б');
    await expect(answer.locator('.pct')).toHaveText('9%');
  }
  expect(errors).toEqual([]);
});

test('гость импортирует выбранные категории Дикси, проверяет их и сохраняет', async ({page}) => {
  await page.addInitScript(() => {
    for (const key of ['welcomed','guided','toured','guide-auto']) localStorage.setItem('cashbacker-'+key,'1');
  });
  await page.goto('/');
  await page.getByRole('button',{name:'Продолжить без входа'}).click();
  await page.getByRole('tab',{name:'Супермаркеты'}).click();
  await page.locator('#addBtn').click();
  await page.locator('#shName').fill('Дикси');
  await page.evaluate(() => {
    window.scanDixyCashback=async()=>({detected:0,items:[]});
  });
  const scanInput=page.locator('#shScanIn');
  await scanInput.setInputFiles({name:'unrelated.png',mimeType:'image/png',buffer:Buffer.from('synthetic unrelated')});
  await expect(page.locator('#shScanNote')).toHaveText('Не удалось найти категории кешбэка супермаркета. Попробуйте загрузить другой скриншот.');
  await expect(scanInput).toBeEnabled();
  await page.evaluate(() => {
    window.scanDixyCashback=async()=>({detected:2,items:[{n:'Хуторок',p:15},{n:'Соки',p:10}]});
  });
  await page.locator('#shScanIn').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from('synthetic')});
  await expect(page.locator('#shCats [data-f=n]')).toHaveCount(2);
  await expect(page.locator('#shCats [data-f=n]').first()).toHaveValue('Хуторок');
  await expect(page.locator('#shCats [data-f=p]').first()).toHaveValue('15');
  await expect(page.locator('#shScanNote')).toContainText('Прочитано: 2 из 2');
  await page.getByRole('button',{name:'Сохранить',exact:true}).click();
  await expect(page.locator('#shForm')).toBeHidden();
  await page.reload();
  await page.getByRole('tab',{name:'Супермаркеты'}).click();
  await page.locator('.lcard[data-edit-shop="Дикси"]').click();
  await expect(page.locator('#shCats [data-f=n]')).toHaveCount(2);
  await expect(page.locator('#shCats [data-f=n]').last()).toHaveValue('Соки');
});

test('гость сохраняет категории X5 именно в выбранном супермаркете', async ({page})=>{
  await page.addInitScript(()=>{
    for(const key of ['welcomed','guided','toured','guide-auto']) localStorage.setItem('cashbacker-'+key,'1');
  });
  await page.goto('/');
  await page.getByRole('button',{name:'Продолжить без входа'}).click();
  await page.getByRole('tab',{name:'Супермаркеты'}).click();
  for(const [market,category,percent] of [['Пятёрочка','Шоколад',20],['Перекрёсток','Соки и нектары',14]]){
    await page.locator('#addBtn').click();
    await page.locator('#shName').fill(market);
    await page.evaluate(({category,percent})=>{
      window.scanX5Cashback=async()=>({detected:1,items:[{n:category,p:percent}]});
    },{category,percent});
    await page.locator('#shScanIn').setInputFiles({name:'synthetic-x5.png',mimeType:'image/png',buffer:Buffer.from('synthetic')});
    await expect(page.locator('#shCats [data-f=n]')).toHaveValue(category);
    await expect(page.locator('#shCats [data-f=p]')).toHaveValue(String(percent));
    await expect(page.locator('#shName')).toHaveValue(market);
    await page.getByRole('button',{name:'Сохранить',exact:true}).click();
    await expect(page.locator('#shForm')).toBeHidden();
  }
  await page.reload();
  await page.getByRole('tab',{name:'Супермаркеты'}).click();
  for(const [market,category] of [['Пятёрочка','Шоколад'],['Перекрёсток','Соки и нектары']]){
    await page.locator('.lcard[data-edit-shop="'+market+'"]').click();
    await expect(page.locator('#shCats [data-f=n]')).toHaveValue(category);
    await page.locator('#shCancel').click();
  }
});
