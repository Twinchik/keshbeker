// Fictional rates and records, based on bank and store names in js/data.js.
export const demoWallet = [
  { id: 'demo-t', bank: 'Т-Банк', style: '#ffdd2d', order: 0, items: [
    { n: 'Супермаркеты', p: 5 }, { n: 'Такси', p: 7 }, { n: 'Кино', p: 10 },
  ] },
  { id: 'demo-sber', bank: 'Сбер', style: '#21a038', order: 1, items: [
    { n: 'Супермаркеты', p: 3 }, { n: 'Аптеки', p: 8 }, { n: 'Транспорт', p: 5 },
  ] },
  { id: 'demo-alfa', bank: 'Альфа-Банк', style: '#ef3124', order: 2, items: [
    { n: 'Супермаркеты', p: 7 }, { n: 'Кафе и рестораны', p: 10 }, { n: 'АЗС', p: 5 },
  ] },
  { id: '_shops', kind: 'shops', items: [], shops: [
    { n: 'ВкусВилл', prog: 'Карта ВкусВилл', p: 3, fav: { cats: [{ n: 'Молочные продукты', p: 10 }], goods: [{ n: 'Овсяное молоко', p: 15 }] } },
    { n: 'Пятёрочка', prog: 'Х5 Клуб', p: 2, fav: { cats: [{ n: 'Овощи и фрукты', p: 10 }], goods: [] } },
  ] },
];

export const demoQueries = ['Супермаркеты', 'Аптеки', 'Пятёрочка', '5411'];

// A fresh document uses temporary storage for both the wallet and auth.
export function demoInitializer() {
  return `(() => {
    const records = ${JSON.stringify(demoWallet)};
    const today = new Date();
    const month = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0');
    for (const record of records) {
      if (record.kind === 'shops') {
        for (const shop of record.shops) shop.fav.month = month;
      } else record.month = month;
    }
    const data = new Map([
      ['cashbacker-guest','1'], ['cashbacker-guest-cards',JSON.stringify(records)], ['keshbeker-theme','light'],
      ...['welcomed','guided','toured','guide-auto'].map(name => ['cashbacker-' + name,'1']),
    ]);
    Object.defineProperty(window, 'localStorage', { configurable: true, value: {
      getItem: key => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, String(value)),
      removeItem: key => data.delete(key),
    } });
  })();`;
}

export const mockSupabase = 'window.supabase={createClient:()=>({auth:{onAuthStateChange(){},getSession:async()=>({data:{session:null}})}})};';
