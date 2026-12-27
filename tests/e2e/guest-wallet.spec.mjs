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
  await expect(page.locator('#authForm')).toHaveCount(0);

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

test('повторный импорт заменяет категории супермаркета, но не любимые товары', async ({page})=>{
  await page.addInitScript(()=>{
    for(const key of ['welcomed','guided','toured','guide-auto']) localStorage.setItem('cashbacker-'+key,'1');
  });
  await page.goto('/');
  await page.getByRole('tab',{name:'Супермаркеты'}).click();
  await page.locator('#addBtn').click();
  await page.locator('#shName').fill('Пятёрочка');
  await page.locator('[data-add=goods]').click();
  await page.locator('#shGoods [data-f=n]').fill('Учебное молоко');
  await page.locator('#shGoods [data-f=p]').fill('5');
  for(const [items,expected] of [
    [[{n:'Рыба',p:18},{n:'Соки',p:14}],['Рыба','Соки']],
    [[{n:'Сметана',p:20},{n:'Шоколад',p:20}],['Сметана','Шоколад']],
    [[],['Сметана','Шоколад']],
  ]){
    await page.evaluate(items=>{ window.scanX5Cashback=async()=>({detected:items.length,items}); },items);
    await page.locator('#shScanIn').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from('synthetic')});
    await expect(page.locator('#shScanNote')).toContainText(items.length?'Прочитано:':'Не удалось найти');
    await expect(page.locator('#shCats [data-f=n]')).toHaveCount(expected.length);
    for(let i=0;i<expected.length;i++) await expect(page.locator('#shCats [data-f=n]').nth(i)).toHaveValue(expected[i]);
    await expect(page.locator('#shGoods [data-f=n]')).toHaveValue('Учебное молоко');
  }
  await page.getByRole('button',{name:'Сохранить',exact:true}).click();
  await page.reload();
  await page.getByRole('tab',{name:'Супермаркеты'}).click();
  await page.locator('.lcard[data-edit-shop="Пятёрочка"]').click();
  await expect(page.locator('#shCats [data-f=n]')).toHaveCount(2);
  await expect(page.locator('#shCats [data-f=n]').first()).toHaveValue('Сметана');
  await expect(page.locator('#shCats [data-f=n]').last()).toHaveValue('Шоколад');
  await expect(page.locator('#shGoods [data-f=n]')).toHaveValue('Учебное молоко');
  // Неподтверждённый импорт не меняет сохранённые данные.
  await page.evaluate(()=>{window.scanX5Cashback=async()=>({detected:1,items:[{n:'Рыба',p:18}]});});
  await page.locator('#shScanIn').setInputFiles({name:'synthetic-cancel.png',mimeType:'image/png',buffer:Buffer.from('synthetic')});
  await expect(page.locator('#shCats [data-f=n]')).toHaveCount(1);
  await expect(page.locator('#shCats [data-f=n]')).toHaveValue('Рыба');
  await page.locator('#shCancel').click();
  await page.locator('.lcard[data-edit-shop="Пятёрочка"]').click();
  await expect(page.locator('#shCats [data-f=n]')).toHaveCount(2);
  await expect(page.locator('#shCats [data-f=n]').first()).toHaveValue('Сметана');
});

test('повторный импорт банка учитывает выбранную вкладку даже при другом месяце на фото', async ({page})=>{
  await page.addInitScript(()=>{
    for(const key of ['welcomed','guided','toured','guide-auto']) localStorage.setItem('cashbacker-'+key,'1');
  });
  await page.goto('/');
  await page.locator('#addBtn').click();
  await page.locator('#edBank').fill('Учебный банк');
  for(const [items,base,month,expected,target] of [
    [[{n:'Такси',p:15}],2,10,['Такси','Всё остальное'],'cur'],
    [[{n:'Аптеки',p:7}],null,11,['Аптеки'],'cur'],
    [[],null,11,['Аптеки'],'cur'],
    [[{n:'Кино',p:10}],null,10,['Кино'],'next'],
  ]){
    const selectedTab=page.locator('#edSeg [data-tab='+target+']');
    await selectedTab.click();
    await page.evaluate(({items,base,month})=>{window.scanCashback=async()=>({items,base,month,bank:''});},{items,base,month});
    await page.locator('#edScanIn').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from('synthetic')});
    await expect(page.locator('#edScanNote')).toContainText(items.length?'Нашёл':'Не нашёл');
    await expect(selectedTab).toHaveAttribute('aria-selected','true');
    await expect(page.locator('#edRows [data-f=n]')).toHaveCount(expected.length);
    for(let i=0;i<expected.length;i++) await expect(page.locator('#edRows [data-f=n]').nth(i)).toHaveValue(expected[i]);
  }
  await page.locator('#edSeg [data-tab=cur]').click();
  await expect(page.locator('#edRows [data-f=n]')).toHaveCount(1);
  await expect(page.locator('#edRows [data-f=n]')).toHaveValue('Аптеки');
  await page.locator('#edSeg [data-tab=next]').click();
  await expect(page.locator('#edRows [data-f=n]')).toHaveValue('Кино');
  await page.locator('#edForm [type=submit]').click();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('cashbacker-local-cards-v1')).find(c=>c.bank==='Учебный банк'));
  expect(saved.items).toMatchObject([{n:'Аптеки',p:7}]);
  expect(saved.next.items).toMatchObject([{n:'Кино',p:10}]);
});

test('импорт банка сохраняет выбор месяца при переключении во время распознавания',async({page})=>{
  await page.addInitScript(()=>{
    for(const key of ['welcomed','guided','toured','guide-auto']) localStorage.setItem('cashbacker-'+key,'1');
  });
  await page.goto('/');
  await page.locator('#addBtn').click();
  await page.evaluate(()=>{
    window.scanCashback=()=>new Promise(resolve=>{window.finishScan=()=>resolve({items:[{n:'Кино',p:5}],month:null});});
  });
  await page.locator('#edScanIn').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from('synthetic')});
  await page.locator('#edSeg [data-tab=next]').click();
  await page.locator('#edN0').fill('Такси');
  await page.evaluate(()=>window.finishScan());
  await expect(page.locator('#edScanNote')).toContainText('Сейчас');
  await expect(page.locator('#edN0')).toHaveValue('Такси');
  await page.locator('#edSeg [data-tab=cur]').click();
  await expect(page.locator('#edN0')).toHaveValue('Кино');
});

test('кошелёк открывает и задвигает карту за 800 мс, сохраняя слой и порядок', async ({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.addInitScript(()=>{
    for(const key of ['welcomed','guided','toured','guide-auto']) localStorage.setItem('cashbacker-'+key,'1');
  });
  await page.goto('/');
  for(const bank of ['Учебный банк А','Учебный банк Б','Учебный банк В']){
    await page.locator('#addBtn').click();
    await page.locator('#edBank').fill(bank);
    await page.locator('#edN0').fill('Аптеки');
    await page.locator('#edP0').fill('5');
    await page.getByRole('button',{name:'Сохранить',exact:true}).click();
    await expect(page.locator('#edForm')).toBeHidden();
  }
  const result=await page.evaluate(()=>{
    const elements=[...document.querySelectorAll('#wallet [data-card]')];
    // Начинаем с закрытой стопки; завершаем движение программно без ожидания таймеров.
    const active=elements.find(el=>Number(el.style.zIndex)===200);
    if(active){globalThis.toggleCard(active.dataset.card); for(const el of elements) el._walletMotion?.finish();}
    const ordered=elements.slice().sort((a,b)=>Number(a.style.zIndex)-Number(b.style.zIndex));
    const target=ordered[1];
    globalThis.toggleCard(target.dataset.card);
    const opening=target._walletMotion;
    const durations=elements.map(el=>el._walletMotion?.effect.getTiming().duration);
    const openFrames=opening.effect.getKeyframes().map(k=>k.transform);
    for(const el of elements) el._walletMotion?.finish();
    globalThis.toggleCard(target.dataset.card);
    const closing=target._walletMotion;
    const returnFrames=closing.effect.getKeyframes().map(k=>k.transform);
    const layer=Number(target.style.zIndex),front=Number(ordered[2].style.zIndex);
    const closeDuration=closing.effect.getTiming().duration;
    for(const el of elements) el._walletMotion?.finish();
    return {durations,openFrames,returnFrames,layer,front,closeDuration,finalLayers:ordered.map(el=>Number(el.style.zIndex))};
  });
  expect(result.durations).toEqual([800,800,800]);
  expect(result.openFrames.some(t=>t.includes('rotate(-3deg)'))).toBeTruthy();
  expect(result.returnFrames.some(t=>t.includes('rotate(-1.5deg)'))).toBeTruthy();
  expect(result.layer).toBeLessThan(result.front);
  expect(result.closeDuration).toBe(800);
  expect(result.finalLayers).toEqual([1,2,3]);
});

test('локальный профиль открывает обратную связь без регистрации', async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>{for(const key of ['welcomed','guided','toured','guide-auto']) localStorage.setItem('cashbacker-'+key,'1');});
  await page.goto('/');
  await page.locator('#acctBtn').click();
  await expect(page.locator('#feedbackBtn')).toHaveCSS('justify-content','center');
  await expect(page.locator('.acct-sheet .acts #feedbackBtn')).toBeVisible();
  const layout=await page.locator('.acct-sheet').evaluate(sheet=>{
    const buttons=['#feedbackBtn','#acctClose'].map(id=>sheet.querySelector(id));
    const rects=buttons.map(b=>b.getBoundingClientRect());
    const fonts=buttons.map(b=>{const s=getComputedStyle(b);return [s.fontFamily,s.fontSize,s.fontWeight,s.lineHeight,s.letterSpacing];});
    return {fonts,left:rects[0].left,right:rects[1].left,firstRight:rects[0].right,topDiff:Math.abs(rects[0].top-rects[1].top),heightDiff:Math.abs(rects[0].height-rects[1].height)};
  });
  expect(layout.fonts[0]).toEqual(layout.fonts[1]);
  expect(layout.firstRight).toBeLessThan(layout.right);
  expect(layout.topDiff).toBeLessThan(1);
  expect(layout.heightDiff).toBeLessThan(1);
  await expect(page.locator('#toLogin, #signOut')).toHaveCount(0);
  await page.getByRole('button',{name:'Обратная связь'}).click();
  await expect(page.locator('#feedbackSend')).toBeVisible();
  await expect(page.locator('#feedbackMessage')).toHaveAttribute('placeholder','Написать своё обращение');
  await expect(page.locator('#feedbackForm .note, #feedbackForm .hint')).toHaveCount(0);
  await page.locator('#feedbackBack').click();
  await expect(page.getByRole('dialog',{name:'Аккаунт'})).toBeVisible();
});

test('без аккаунта отправляет только текст, тему и контакт; повтор после ошибки',async({page})=>{
  await page.addInitScript(()=>{for(const key of ['welcomed','guided','toured','guide-auto']) localStorage.setItem('cashbacker-'+key,'1');});
  const requests=[];
  await page.route('https://test.invalid/functions/v1/feedback-public',async route=>{
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization, apikey, content-type','access-control-allow-methods':'POST, OPTIONS'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    requests.push(route.request().postDataJSON());
    return route.fulfill({status:requests.length===1?502:200,headers,json:{ok:requests.length>1}});
  });
  await page.goto('/');
  await page.locator('#acctBtn').click();
  await page.locator('#feedbackBtn').click();
  await page.locator('#feedbackCategory').selectOption('partnership');
  await page.locator('#feedbackMessage').fill('Синтетическое предложение');
  await page.locator('#feedbackContact').fill('test@example.invalid');
  await page.locator('#feedbackSend').click();
  await expect(page.locator('#feedbackStatus')).toContainText('Не удалось отправить');
  await expect(page.locator('#feedbackMessage')).toHaveValue('Синтетическое предложение');
  await page.locator('#feedbackSend').click();
  await expect(page.locator('#feedbackStatus')).toHaveText('Спасибо! Сообщение отправлено.');
  expect(requests).toEqual(Array(2).fill({category:'partnership',message:'Синтетическое предложение',contact:'test@example.invalid'}));
});

test('переносит локальный кеш активного веб-аккаунта и не обращается к Auth',async({page})=>{
  const authRequests=[];page.on('request',r=>{if(r.url().includes('/auth/v1/'))authRequests.push(r.url());});
  await page.addInitScript(()=>{
    for(const key of ['welcomed','guided','toured','guide-auto']) localStorage.setItem('cashbacker-'+key,'1');
    if(!localStorage.getItem('cashbacker-local-cards-v1')){
      localStorage.setItem('sb-fzxhmkcrzuwothrtpflm-auth-token',JSON.stringify({user:{id:'12345678-1234-1234-1234-123456789abc'}}));
      localStorage.setItem('cashback-wallet-cache-v2',JSON.stringify([{id:'demo',bank:'Сохранённый банк',style:'blue',items:[{n:'Аптеки',p:7}]}]));
      localStorage.setItem('cashbacker-guest-cards',JSON.stringify([{id:'guest',bank:'Отдельная копия',items:[]}]));
    }
  });
  await page.goto('/');
  await expect(page.locator('#wallet')).toContainText('Сохранённый банк');
  await expect(page.locator('#wallet')).not.toContainText('Отдельная копия');
  expect(await page.evaluate(()=>localStorage.getItem('sb-fzxhmkcrzuwothrtpflm-auth-token'))).toBeNull();
  expect(await page.evaluate(()=>localStorage.getItem('cashbacker-guest-cards'))).toContain('Отдельная копия');
  await page.reload();await expect(page.locator('#wallet')).toContainText('Сохранённый банк');
  expect(authRequests).toEqual([]);
});

test('установка видна рядом с названием, инструкция работает на iPhone и узком экране',async({page})=>{
  await page.setViewportSize({width:320,height:700});
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'userAgent',{configurable:true,value:'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) Safari/605.1'});
    for(const key of ['welcomed','guided','toured','guide-auto'])localStorage.setItem('cashbacker-'+key,'1');
  });
  await page.goto('/');
  const button=page.locator('.brand-title #headerInstall');
  await expect(button).toBeVisible();
  const bounds=await page.locator('.top').evaluate(el=>({brand:el.querySelector('.brand').getBoundingClientRect().right,actions:el.querySelector('.hdr-r').getBoundingClientRect().left}));
  expect(bounds.brand).toBeLessThanOrEqual(bounds.actions);
  await button.click();
  const dialog=page.getByRole('dialog',{name:'Установить приложение'});
  await expect(dialog).toContainText('На экран Домой');
  await dialog.getByRole('button',{name:'Понятно'}).click();
  await expect(dialog).toBeHidden();
});

test('без системного диалога установки есть инструкция, после установки кнопка скрыта',async({page})=>{
  await page.addInitScript(()=>{
    for(const key of ['welcomed','guided','toured','guide-auto'])localStorage.setItem('cashbacker-'+key,'1');
  });
  await page.goto('/');
  await page.addInitScript(()=>{addEventListener("beforeinstallprompt",event=>event.stopImmediatePropagation(),true);});
  await page.reload();
  await page.locator('#headerInstall').click();
  await expect(page.getByRole('dialog',{name:'Установить приложение'})).toContainText('Chrome');
  await page.getByRole('button',{name:'Понятно'}).click();
  await page.evaluate(()=>{dispatchEvent(new Event('appinstalled'));});
  await expect(page.locator('#headerInstall')).toBeHidden();
  await page.locator('#acctBtn').click();
  await expect(page.locator('.acct-sheet [data-install]')).toBeHidden();
});

test('в установленном PWA кнопка установки скрыта с первого запуска',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'standalone',{configurable:true,value:true});
    for(const key of ['welcomed','guided','toured','guide-auto'])localStorage.setItem('cashbacker-'+key,'1');
  });
  await page.goto('/');
  await expect(page.locator('#headerInstall')).toBeHidden();
});

test('браузерный диалог установки вызывается из шапки',async({page})=>{
  await page.addInitScript(()=>{
    for(const key of ['welcomed','guided','toured','guide-auto'])localStorage.setItem('cashbacker-'+key,'1');
  });
  await page.goto('/');
  await page.evaluate(()=>{
    window.installCalls=0;
    const event=new Event('beforeinstallprompt',{cancelable:true});
    Object.defineProperties(event,{prompt:{value:async()=>{window.installCalls++;}},userChoice:{value:Promise.resolve({outcome:'accepted'})}});
    dispatchEvent(event);
  });
  await page.locator('#headerInstall').click();
  await expect.poll(()=>page.evaluate(()=>window.installCalls)).toBe(1);
  await expect(page.locator('#headerInstall')).toBeHidden();
});

test('кнопка установки под названием на вкладках карт и супермаркетов',async({page})=>{
  await page.addInitScript(()=>{
    for(const key of ['welcomed','guided','toured','guide-auto'])localStorage.setItem('cashbacker-'+key,'1');
  });
  for(const width of [320,390,480,768]){
    await page.setViewportSize({width,height:844});
    await page.goto('/');
    await expect(page.locator('#headerInstall')).toBeVisible();
    for(const tab of ['Карты','Супермаркеты']){
      await page.getByRole('tab',{name:tab,exact:true}).click();
      const bounds=await page.locator('.top').evaluate(el=>{
        const title=el.querySelector('.brand h1').getBoundingClientRect();
        const install=el.querySelector('#headerInstall').getBoundingClientRect();
        const month=el.querySelector('#monthLbl').getBoundingClientRect();
        return {titleBottom:title.bottom,titleLeft:title.left,installTop:install.top,installLeft:install.left,installBottom:install.bottom,monthTop:month.top};
      });
      expect(bounds.installTop).toBeGreaterThanOrEqual(bounds.titleBottom);
      expect(Math.abs(bounds.installLeft-bounds.titleLeft)).toBeLessThan(1);
      expect(bounds.monthTop).toBeGreaterThanOrEqual(bounds.installBottom);
    }
  }
});

test('редактор кешбека и настройки карты разделены и сохраняют независимые данные',async({page})=>{
  await page.addInitScript(()=>{
    for(const key of ['welcomed','guided','toured','guide-auto'])localStorage.setItem('cashbacker-'+key,'1');
    if(!localStorage.getItem('cashbacker-local-cards-v1'))localStorage.setItem('cashbacker-local-cards-v1',JSON.stringify([{id:'demo',bank:'Учебный банк',label:'Black',style:'blue',order:4,month:'2026-11',items:[{n:'Аптеки',p:7}],next:{month:'2026-12',items:[{n:'Кино',p:10}]},shops:[{n:'Дикси',p:3}]}]));
  });
  await page.goto('/');
  await page.locator('#wallet [data-card="demo"]').click();
  await page.locator('[data-edit]').click();
  await expect(page.getByRole('dialog',{name:'Изменить кешбек'})).toBeVisible();
  for(const id of ['edBank','edLabel','edSw','edPhPrev','edDel'])await expect(page.locator('#'+id)).toBeHidden();
  await expect(page.locator('#edScan')).toBeVisible();
  const category=page.locator('#edN0');
  await expect(page.locator('#edRows .category-icon')).toHaveCount(0);
  await expect(category).toHaveValue('Аптеки');
  await category.fill('Так');
  await expect(page.getByRole('option',{name:'Такси',exact:true})).toHaveText('Такси');
  await page.getByRole('option',{name:'Такси',exact:true}).click();
  await expect(category).toHaveValue('Такси');
  await page.locator('#edP0').fill('12');
  await page.locator('#edAdd').click();
  await page.locator('#edN1').fill('Моя категория');
  await page.locator('#edP1').fill('6');
  await page.locator('#edForm button[type=submit]').click();
  await expect(page.locator('.row .n').filter({hasText:'Такси'}).first()).toHaveText('Такси');
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('cashbacker-local-cards-v1')).find(x=>x.id==='demo'));
  expect(saved).toMatchObject({bank:'Учебный банк',label:'Black',style:'blue',order:4,items:[{n:'Такси',p:12},{n:'Моя категория',p:6}],next:{month:'2026-12',items:[{n:'Кино',p:10}]},shops:[{n:'Дикси',p:3}]});
  await page.locator('[data-settings]').click();
  await expect(page.getByRole('dialog',{name:'Настройки карты'})).toBeVisible();
  await expect(page.locator('#edBank')).toBeVisible();
  await expect(page.locator('#edRows')).toBeHidden();
  await expect(page.locator('#edScan')).toBeHidden();
  await page.locator('#edLabel').fill('Platinum');
  await page.locator('#edSw [data-st=red]').click();
  await page.locator('#edForm button[type=submit]').click();
  const after=await page.evaluate(()=>JSON.parse(localStorage.getItem('cashbacker-local-cards-v1')).find(x=>x.id==='demo'));
  expect(after).toEqual({...saved,label:'Platinum',style:'red',custom:null,photo:null});
  await page.locator('[data-editnext]').click();
  await expect(page.locator('#edSeg [data-tab=next]')).toHaveAttribute('aria-selected','true');
  await expect(page.locator('#edN0')).toHaveValue('Кино');
  await page.locator('#edP0').fill('18');
  await page.locator('#edForm button[type=submit]').click();
  await page.reload();
  const final=await page.evaluate(()=>JSON.parse(localStorage.getItem('cashbacker-local-cards-v1')).find(x=>x.id==='demo'));
  expect(final.items).toEqual(saved.items);
  expect(final.next.items).toEqual([{n:'Кино',p:18}]);
  expect(final.label).toBe('Platinum');
});

test('единое поле категорий и товаров супермаркета, отдельные настройки',async({page})=>{
  await page.addInitScript(()=>{
    for(const key of ['welcomed','guided','toured','guide-auto'])localStorage.setItem('cashbacker-'+key,'1');
  });
  await page.goto('/');
  await page.getByRole('tab',{name:'Супермаркеты'}).click();
  await page.locator('#addBtn').click();
  await page.locator('#shName').fill('Пятёрочка');
  await page.locator('#shP').fill('4');
  await page.locator('[data-add=cats]').click();
  const cat=page.locator('#shCats [data-f=n]');
  await cat.fill('Молоч');
  await expect(page.locator('#shFavBox .category-icon')).toHaveCount(0);
  await expect(page.getByRole('option',{name:'Молочные продукты',exact:true})).toHaveText('Молочные продукты');
  await page.getByRole('option',{name:'Молочные продукты',exact:true}).click();
  await expect(cat).toHaveValue('Молочные продукты');
  await page.locator('#shCats [data-f=p]').fill('10');
  await page.locator('[data-add=goods]').click();
  await page.locator('#shGoods [data-f=n]').fill('Молоко');
  await expect(page.locator('#shGoods .category-icon')).toHaveCount(0);
  await page.locator('#shGoods [data-f=p]').fill('15');
  await page.locator('#shForm button[type=submit]').click();
  await page.locator('.lcard[data-edit-shop="Пятёрочка"]').click();
  await expect(page.locator('#shName')).toBeHidden();
  await expect(page.locator('#shScan')).toBeVisible();
  await expect(cat).toHaveValue('Молочные продукты');
  await cat.fill('Рыб');
  await cat.press('ArrowDown');
  await cat.press('Enter');
  await expect(cat).toHaveValue('Рыба и морепродукты');
  await page.locator('#shForm button[type=submit]').click();
  await page.locator('[data-shop-settings="Пятёрочка"]').click();
  await expect(page.locator('#shName')).toBeVisible();
  await expect(page.locator('#shFavBox')).toBeHidden();
  await page.locator('#shSw [data-st=red]').click();
  await page.locator('#shForm button[type=submit]').click();
  await page.reload();
  await page.getByRole('tab',{name:'Супермаркеты'}).click();
  await page.locator('.lcard[data-edit-shop="Пятёрочка"]').click();
  await expect(cat).toHaveValue('Рыба и морепродукты');
  await expect(page.locator('#shGoods [data-f=n]')).toHaveValue('Молоко');
  await expect(page.locator('#shP')).toHaveValue('4');
});

test('супермаркеты: категории внутри цветной карты, управление на всю ширину снизу',async({page})=>{
  await page.addInitScript(()=>{
    for(const key of ['welcomed','guided','toured','guide-auto'])localStorage.setItem('cashbacker-'+key,'1');
    if(!localStorage.getItem('cashbacker-local-cards-v1'))localStorage.setItem('cashbacker-local-cards-v1',JSON.stringify([{id:'_shops',kind:'shops',items:[],shops:[
      {n:'Дикси',prog:'Дикси',p:2,fav:{month:'2026-11',cats:[{n:'Хуторок',p:15},{n:'Большие цитрусы',p:10},{n:'Фрукты и овощи замороженные',p:10}],goods:[{n:'Молоко',p:7}]}},
      {n:'Пятёрочка',prog:'Пятёрочка',p:5,style:'white',fav:{month:'2026-10',cats:[{n:'Шоколад',p:20}],goods:[]}},
      {n:'Перекрёсток',prog:'Перекрёсток',p:3}
    ]}]));
  });
  await page.goto('/');
  await page.getByRole('tab',{name:'Супермаркеты'}).click();
  await expect(page.locator('.shop .lcard')).toHaveCount(3);
  const dixie=page.locator('.shop[data-edit-shop="Дикси"]');
  const colored=dixie.locator('.lcard'), controls=dixie.locator('.shop-actions');
  await expect(colored.locator('.fchip')).toHaveCount(4);
  await expect(colored).toContainText('Молоко');
  await expect(colored).not.toContainText('Любимое в');
  await expect(page.locator('.lcard[data-edit-shop="Пятёрочка"] .lc-stale')).toBeVisible();
  for(const width of [320,390,480,768]){
    await page.setViewportSize({width,height:844});
    const geo=await dixie.evaluate(el=>{
      const card=el.querySelector('.lcard'),actions=el.querySelector('.shop-actions'),edit=actions.querySelector('[data-edit-shop]'),gear=actions.querySelector('[data-shop-settings]');
      const a=card.getBoundingClientRect(),b=actions.getBoundingClientRect(),c=edit.getBoundingClientRect(),d=gear.getBoundingClientRect();
      return {aligned:Math.abs(a.left-b.left)<1&&Math.abs(a.right-b.right)<1&&Math.abs(a.left-c.left)<1&&Math.abs(a.right-d.right)<1,below:b.top>=a.bottom,fit:card.scrollWidth<=card.clientWidth+1&&actions.scrollWidth<=actions.clientWidth+1,gear:d.width,allInside:[...card.querySelectorAll('.fchip')].every(x=>x.getBoundingClientRect().right<=a.right)};
    });
    expect(geo).toEqual({aligned:true,below:true,fit:true,gear:44,allInside:true});
  }
  await controls.locator('[data-edit-shop]').click();
  await expect(page.locator('#shFavBox')).toBeVisible();
  await expect(page.locator('#shName')).toBeHidden();
  await page.locator('#shCancel').click();
  await controls.locator('[data-shop-settings]').click();
  await expect(page.locator('#shName')).toBeVisible();
  await expect(page.locator('#shFavBox')).toBeHidden();
  await page.locator('#shCancel').click();
  await colored.click();
  await expect(page.locator('#shFavBox')).toBeVisible();
});

test('касание и прокрутка карточки супермаркета без затемнения и ложного эффекта нажатия',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.addInitScript(()=>{
    for(const key of ['welcomed','guided','toured','guide-auto'])localStorage.setItem('cashbacker-'+key,'1');
    localStorage.setItem('cashbacker-local-cards-v1',JSON.stringify([{id:'_shops',kind:'shops',items:[],shops:[{n:'Дикси',prog:'Дикси',p:2,fav:{month:'2026-11',cats:[{n:'Соки',p:10}],goods:[]}}]}]));
  });
  await page.goto('/');
  await page.getByRole('tab',{name:'Супермаркеты'}).click();
  const shop=page.locator('.shop[data-edit-shop="Дикси"]');
  await expect(shop).toBeVisible();
  for(const target of [shop.locator('.lcard'),shop.locator('.shop-actions [data-edit-shop]'),shop.locator('[data-shop-settings]')]){
    const rect=await target.boundingBox();
    const event={pointerId:8,pointerType:'touch',isPrimary:true,clientX:rect.x+10,clientY:rect.y+10,button:0,buttons:1};
    await target.dispatchEvent('pointerdown',event);
    await expect(shop.locator('.ripple, .btn.down')).toHaveCount(0);
    await target.dispatchEvent('pointermove',{...event,clientY:event.clientY+35});
    await target.dispatchEvent('pointercancel',{...event,buttons:0});
    await expect(shop.locator('.ripple, .btn.down')).toHaveCount(0);
    await expect(page.locator('#shForm')).toHaveCount(0);
  }
  await shop.locator('.lcard').click();
  await expect(page.locator('#shFavBox')).toBeVisible();
  await page.locator('#shCancel').click();
  await shop.locator('.shop-actions [data-edit-shop]').click();
  await expect(page.locator('#shFavBox')).toBeVisible();
  await page.locator('#shCancel').click();
  await shop.locator('[data-shop-settings]').click();
  await expect(page.locator('#shName')).toBeVisible();
});
