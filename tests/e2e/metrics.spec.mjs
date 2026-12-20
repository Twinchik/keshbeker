import { test, expect } from '@playwright/test';

const tag='https://mc.yandex.ru/metrika/tag.js';
const frame='iframe[title="Яндекс Метрика"]';
const consent='cashbacker-analytics-consent-v1';
const stub=`
  const calls=Array.from(ym.a || [], args=>Array.from(args));
  window.ym=(...args)=>calls.push(args);
  window.readCalls=()=>calls;
`;
test.beforeEach(async ({context,baseURL})=>{
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin===baseURL) return route.continue();
    if(url.href===tag) return route.fulfill({contentType:'application/javascript',body:stub});
    return route.abort();
  });
  await context.addInitScript(()=>{
    if(window!==top) return;
    for(const key of ['welcomed','guided','toured','guide-auto']) localStorage.setItem('cashbacker-'+key,'1');
  });
});

test('Метрика не загружается до согласия и после отказа',async({page})=>{
  const requests=[];
  page.on('request',r=>{if(r.url().includes('yandex')) requests.push(r.url());});
  await page.goto('/');
  await expect(page.locator('#metricsPanel')).toBeVisible();
  await page.locator('#metricsDecline').click();
  await page.reload();
  await expect(page.locator('#metricsToggle')).toContainText('выключена');
  await expect(page.locator(frame)).toHaveCount(0);
  expect(requests).toEqual([]);
});

for(const platform of ['web','pwa','ios','android']){
  test('Метрика изолирована от кошелька и различает платформу '+platform,async({page,baseURL})=>{
    await page.addInitScript(p=>{
      if(window!==top) return;
      if(p==='pwa') Object.defineProperty(navigator,'standalone',{value:true});
      if(['ios','android'].includes(p)){
        window.KESHBEKER_NATIVE={};
        window.Capacitor={getPlatform:()=>p};
      }
    },platform);
    await page.goto('/?secret=private#private');
    await page.locator('#metricsAllow').click();
    const sandbox=page.frame({url:'about:srcdoc'});
    await sandbox.waitForFunction(()=>!!window.readCalls);
    expect(await sandbox.evaluate(()=>{
      try{return parent.document.body.innerHTML;}catch{return 'isolated';}
    })).toBe('isolated');
    await page.evaluate(()=>{
      window.track('search_cashback',{q:'private'});
      window.track('help',{t:'private'});
      window.track('private');
    });
    const getCalls=()=>sandbox.evaluate(()=>window.readCalls());
    await expect.poll(getCalls).toContainEqual([114174613,'reachGoal','search_cashback']);
    await expect.poll(getCalls).toContainEqual([114174613,'reachGoal','help']);
    const calls=await getCalls();
    const url=['ios','android'].includes(platform)?'https://twinchik.github.io/keshbeker/app/'+platform+'/':baseURL+'/';
    expect(calls[0][2]).toMatchObject({webvisor:false,clickmap:false,trackLinks:false,ecommerce:false,disableYtm:true,defer:true,url});
    expect(calls[1]).toEqual([114174613,'hit',url,{params:{platform},referer:''}]);
    expect(calls.filter(c=>c[2]==='app_open')).toHaveLength(1);
    expect(calls.filter(c=>c[2]==='app_open_standalone')).toHaveLength(platform==='pwa'?1:0);
    expect(JSON.stringify(calls)).not.toContain('private');
    await page.locator('#acctBtn').click();
    await page.locator('[data-metrics-open]').click();
    await page.locator('#metricsDecline').click();
    await expect(page.locator(frame)).toHaveCount(0);
    await page.reload();
    await expect(page.locator(frame)).toHaveCount(0);
  });
}

test('Метрика учитывает сохранённые карты и поиск без текста, отзыв работает между вкладками',async({page,context})=>{
  await page.goto('/');
  await page.locator('#metricsAllow').click();
  const other=await context.newPage();
  await other.goto('/');
  await expect(other.locator(frame)).toHaveCount(1);
  for(const name of ['private1','private2']){
    await page.locator('#addBtn').click();
    await page.locator('#edBank').fill(name);
    await page.locator('#edN0').fill('Аптеки');
    await page.locator('#edP0').fill('8');
    await page.getByRole('button',{name:'Сохранить',exact:true}).click();
  }
  await page.locator('#q').fill('Аптеки');
  const calls=()=>page.frame({url:'about:srcdoc'}).evaluate(()=>window.readCalls());
  await expect.poll(calls).toContainEqual([114174613,'reachGoal','search_result']);
  const events=(await calls()).filter(c=>c[1]==='reachGoal');
  expect(events.map(c=>c[2])).toEqual(['app_open','card_add','first_card','card_add','multiple_cards','search_cashback','search_result']);
  expect(events.every(c=>c.length===3)).toBe(true);
  await other.evaluate(key=>localStorage.removeItem(key),consent);
  await expect(page.locator(frame)).toHaveCount(0);
  await expect(page.locator('#metricsPanel')).toBeVisible();
});

test('Метрика при заблокированном счётчике не мешает кошельку',async({page})=>{
  await page.route(tag,r=>r.abort());
  await page.goto('/');
  await page.locator('#metricsAllow').click();
  await expect(page.locator('#metricsNotice')).toContainText('недоступен');
  await expect(page.locator(frame)).toHaveCount(0);
  await page.locator('#addBtn').click();
  await expect(page.locator('#edForm')).toBeVisible();
});
