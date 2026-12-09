import { beforeEach, expect, it } from 'vitest';
import { browserContext } from '../fixtures/browser-context.mjs';

let parseCashback;
beforeEach(() => { parseCashback = browserContext('js/data.js', 'js/scan.js').get('parseCashback'); });

// @covers js/scan.js#parseCashback
it('читает русские категории, дробную ставку и базовый кешбек', () => {
  expect(parseCashback('Сбер\nНоябрь\nАптеки 7,5%\n5% Такси\nВсё остальное 1%'))
    .toEqual({ bank: 'Сбер', month: 10, base: 1, items: [{ n: 'Аптеки', p: 7.5 }, { n: 'Такси', p: 5 }] });
});

it('собирает плитки с отдельной строкой для процента и выбирает больший дубль', () => {
  expect(parseCashback('Аптеки\n3%\n7% Аптеки\n\n5%\nТакси').items)
    .toEqual([{ n: 'Аптеки', p: 7 }, { n: 'Такси', p: 5 }]);
});

it('пропускает статус, кнопки и предложения без применимого процента', () => {
  expect(parseCashback('12:34 85%\nПодробнее\nАптеки 0%\nДо 30% у партнёров').items).toEqual([]);
});

it('возвращает пустой результат OCR', () => {
  expect(parseCashback('')).toEqual({ items: [], base: null, month: -1, bank: '' });
});

it.each(['Аптеки 100%', '100% Аптеки', 'Аптеки\n100%', '100%\nАптеки', 'Аптеки 100,00％'])(
  'распознаёт полную ставку: %s', text => {
    expect(parseCashback(text).items).toEqual([{ n: 'Аптеки', p: 100 }]);
  }
);

it.each(['Аптеки 105%', 'Аптеки 100,01%', 'Аптеки 1005%', 'Аптеки 999%'])(
  'отклоняет ставку выше 100%%: %s', text => {
    expect(parseCashback(text).items).toEqual([]);
  }
);

it('распознаёт базовую ставку 100%', () => {
  expect(parseCashback('Всё остальное 100%').base).toBe(100);
});

// @covers js/scan.js#layoutText
it('сохраняет 100% при разборе плиток с координатами', () => {
  const layoutText = browserContext('js/data.js', 'js/scan.js').get('layoutText');
  const row = (y, entries) => ({
    bbox: { y0: y, y1: y + 20 },
    words: entries.map(([text, x0]) => ({ text, bbox: { x0, x1: x0 + 70 } })),
  });
  const lines = [row(0, [['100%', 0], ['5%', 250]]), row(25, [['Аптеки', 0], ['Такси', 250]])];
  expect(parseCashback(layoutText(lines, 500)).items)
    .toEqual([{ n: 'Аптеки', p: 100 }, { n: 'Такси', p: 5 }]);
});

// @covers js/scan.js#selectedDixyRows
it('находит зелёные галочки, а оранжевые плюсы и светлый фон игнорирует', () => {
  const app = browserContext('js/data.js', 'js/scan.js');
  const width=400, height=400, data=new Uint8ClampedArray(width*height*4);
  data.fill(255);
  const mark=(cx,cy,color)=>{ for(let y=cy-6;y<=cy+6;y++) for(let x=cx-9;x<=cx+9;x++) data.set(color,(y*width+x)*4); };
  mark(360,80,[140,204,0,255]); mark(360,150,[255,125,0,255]);
  mark(360,220,[235,247,205,255]); mark(360,290,[140,204,0,255]);
  expect(app.get('selectedDixyRows')({width,height,data})).toEqual([80,290]);
});

// @covers js/scan.js#parseDixyRow
it.each([
  ['© 15%)\nХуторок', {n:'Хуторок',p:15}],
  ['10％\nКаши, хлопья,\nсухие завтраки', {n:'Каши, хлопья, сухие завтраки',p:10}],
  ['10,5%\nБольшие Цитрусы', {n:'Большие Цитрусы',p:10.5}],
  ['105%\nСоки', null],
  ['15%\n', null],
  ['10% 20%\nСоки', null],
])('разбирает одну выбранную строку Дикси: %s', (text, expected) => {
  const app = browserContext('js/data.js', 'js/scan.js');
  expect(app.get('parseDixyRow')(text)).toEqual(expected);
});

// @covers js/scan.js#x5Badges
it('выделяет только широкие зелёные плашки X5, а не логотипы, галочки или баннер', () => {
  const app=browserContext('js/data.js','js/scan.js');
  const width=400,height=800,data=new Uint8ClampedArray(width*height*4); data.fill(255);
  const rect=(l,t,r,b,color)=>{ for(let y=t;y<=b;y++) for(let x=l;x<=r;x++) data.set(color,(y*width+x)*4); };
  rect(330,260,370,281,[58,155,47,255]); rect(331,330,373,351,[58,155,47,255]);
  rect(355,400,365,410,[140,204,0,255]); rect(40,500,70,530,[58,155,47,255]); rect(200,650,270,700,[58,155,47,255]);
  expect(app.get('x5Badges')({width,height,data})).toEqual([{left:330,right:370,top:260,bottom:281},{left:331,right:373,top:330,bottom:351}]);
});

// @covers js/scan.js#x5Section
it('ограничивает категории заголовком текущего магазина и не импортирует блок других магазинов', () => {
  const section=browserContext('js/data.js','js/scan.js').get('x5Section');
  expect(section([{text:'Любимые категории',bbox:{y0:10,y1:30}},{text:'В других магазинах',bbox:{y0:500,y1:520}}],48,800)).toEqual({start:78,end:548});
  expect(section([{text:'Реклама',bbox:{y0:10,y1:30}}],48,800)).toBeNull();
});

// @covers js/scan.js#parseX5Row
it.each([
  ['Сметана\nИ на товары со скидкой','20%',{n:'Сметана',p:20}],
  ['Пирожки, выпечка и бисквиты','‚ 12%.',{n:'Пирожки, выпечка и бисквиты',p:12}],
  ['Новый год вкуснее с шоколадом!\nИ на товары со скидкой','20%',{n:'Шоколад',p:20}],
  ['Рыба: солёная, копченая, сушеная','1 18%',{n:'Рыба: солёная, копченая, сушеная',p:18}],
  ['Соки и нектары','› 14%',{n:'Соки и нектары',p:14}],
  ['Секретная категория','20%',null],
  ['В других магазинах','18%',null],
  ['Сметана','105%',null],
  ['Сметана','10% 20%',null],
  ['Сметана','',null],
])('разбирает категорию X5: %s', (n,p,expected)=>{
  expect(browserContext('js/data.js','js/scan.js').get('parseX5Row')(n,p)).toEqual(expected);
});
