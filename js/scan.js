// Кешбекер — кешбек со скриншота приложения банка.
// Текст распознаётся прямо в телефоне (Tesseract, русский язык) — скриншот никуда не отправляется.
// В первый раз скачивается движок и словарь (несколько МБ), дальше браузер берёт их из кеша.
// Словарь (быстрая русская модель tessdata_fast) лежит рядом с сайтом: ocr/rus.traineddata.

const OCR_JS = globalThis.KESHBEKER_NATIVE?.ocr.script || "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
let ocrLoad = null, ocrWorker = null, ocrProgress = null;
function loadOcr(){
  if(window.Tesseract) return Promise.resolve(window.Tesseract);
  return ocrLoad ||= new Promise((res, rej) => {
    const s = document.createElement("script"); s.src = OCR_JS; s.async = true; s.crossOrigin = "anonymous";
    s.onload = () => window.Tesseract ? res(window.Tesseract) : rej(new Error("no lib"));
    s.onerror = () => { ocrLoad = null; s.remove(); rej(new Error("load")); };
    document.head.appendChild(s);
  });
}
async function ocrGetWorker(){
  const T = await loadOcr();
  ocrWorker ||= T.createWorker(["rus", "eng"], 1, {
    langPath: new URL("ocr/", location.href).href, gzip: false,
    ...(globalThis.KESHBEKER_NATIVE ? { workerPath: globalThis.KESHBEKER_NATIVE.ocr.workerPath, corePath: globalThis.KESHBEKER_NATIVE.ocr.corePath } : {}),
    logger: m => ocrProgress?.(m)
  }).catch(e => { ocrWorker = null; throw e; });
  return ocrWorker;
}
// скриншот → холст не шире 1100 px (быстрее и точность та же)
async function ocrImage(file, grayscale=true){
  let src;
  try{ src = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch{ src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); }); }
  const k = Math.min(1, 1100 / src.width), cv = document.createElement("canvas");
  cv.width = Math.round(src.width * k); cv.height = Math.round(src.height * k);
  const g = cv.getContext("2d"); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(src, 0, 0, cv.width, cv.height);
  if(!grayscale) return cv; // для Дикси нужны исходные цвета галочек и плашек
  const d = g.getImageData(0, 0, cv.width, cv.height), px = d.data;
  for(let i = 0; i < px.length; i += 4){ const y = px[i] * .299 + px[i + 1] * .587 + px[i + 2] * .114; px[i] = px[i + 1] = px[i + 2] = y; }
  g.putImageData(d, 0, 0);
  return cv;
}
// распознать скриншот: onStep("load" | "read", доля 0..1)
async function scanCashback(file, onStep){
  ocrProgress = m => {
    if(/recogniz/i.test(m.status)) onStep?.("read", m.progress || 0);
    else onStep?.("load", m.progress || 0);
  };
  try{
    onStep?.("load", 0);
    const [w, img] = await Promise.all([ocrGetWorker(), ocrImage(file)]);
    const { data } = await w.recognize(img);
    return parseCashback(data.lines?.length ? layoutText(data.lines, img.width) : (data.text || ""));
  } finally { ocrProgress = null; }
}

/* ---------- разбор текста ----------
   Ищем строки с процентом: «5% Кино» (Т-Банк) или «Супермаркеты 5%» (Сбер, Альфа).
   Длинное название, перенесённое на вторую строку («М.Косметик в / Шопинге»), склеиваем.
   Кнопки («Перейти», «Подробнее»), значки и строку «Условия программы…» выкидываем. */
const OCR_UI = ["перейти","подробнее","выбрать","подключить","активировать","изменить","смотреть","открыть","закрыть","условия","оформить"];
const OCR_MONTHS = ["январ","феврал","март","апрел","ма[йяе]","июн","июл","август","сентябр","октябр","ноябр","декабр"];
const OCR_BANKS = [[/т[\s\-_.—–]?[бв]анк|тинькофф/,"Т-Банк"],[/сбер/,"Сбер"],[/альфа/,"Альфа-Банк"],[/(^|[^а-яё])втб([^а-яё]|$)/,"ВТБ"],[/озон|ozon/,"Озон Банк"],[/яндекс/,"Яндекс Банк"],[/газпромбанк/,"Газпромбанк"],[/(^|[^а-яё])мтс([^а-яё]|$)/,"МТС Банк"],[/райффайзен/,"Райффайзен"],[/совкомбанк|халва/,"Совкомбанк"]];
const OCR_PREP = /\s(в|во|на|и|за|с|со|у|по|для|от|из|к)$/i;
/* строки с координатами слов → текст.
   Плитки: в одной строке несколько процентов («0,5%  15%  4%» у Сбера, «7%  2%» у Альфы).
   Каждый процент связываем с названием в своей колонке — над ним (Сбер) или под ним (Альфа)
   и выдаём строкой «Название 15%». Остальное идёт как есть; большие промежутки — пустая строка. */
function layoutText(lines, W){
  const gap = W * 0.06, tol = W * 0.04;
  const rows = lines.map(l => {
    const segs = [];
    for(const w of [...(l.words || [])].filter(w => w.text && w.text.trim()).sort((a, b) => a.bbox.x0 - b.bbox.x0)){
      const s = segs[segs.length - 1];
      if(s && w.bbox.x0 - s.x1 < gap){ s.t += " " + w.text; s.x1 = w.bbox.x1; } else segs.push({ t: w.text, x0: w.bbox.x0, x1: w.bbox.x1 });
    }
    return { segs, y0: l.bbox.y0, y1: l.bbox.y1 };
  }).filter(r => r.segs.length).sort((a, b) => a.y0 - b.y0);
  const H = r => Math.max(8, r.y1 - r.y0);
  const isPct = s => { const m = s.t.match(/(\d+(?:[.,]\d+)?)\s*[%％]/); return m && (s.t.replace(m[0], "").match(/[a-zа-яё]/gi) || []).length <= 2 ? m[1] + "%" : null; };   // «15% we» — процент с мусором от картинки
  const isTile = r => r.segs.filter(isPct).length >= 2;
  const used = new Set(), emit = new Map();
  rows.forEach((r, i) => {
    if(!isTile(r)) return;
    const cols = r.segs.filter(isPct), col = s => { let c = -1; cols.forEach((p, k) => { if(p.x0 <= s.x0 + tol) c = k; }); return c; };
    const free = k => k >= 0 && k < rows.length && !used.has(k) && !isTile(rows[k]);
    let grp = [];
    const b = i + 1;
    if(free(b) && rows[b].y0 - r.y1 < 1.5 * H(r) && new Set(rows[b].segs.map(col)).size >= 2){   // названия под процентами
      grp = [b]; for(let k = b + 1; free(k) && rows[k].y0 - rows[k - 1].y1 < .8 * H(rows[k - 1]); k++) grp.push(k);
    } else if(free(i - 1) && r.y0 - rows[i - 1].y1 < 12 * H(r)){                                     // названия над процентами
      grp = [i - 1]; for(let k = i - 2; free(k) && rows[k + 1].y0 - rows[k].y1 < .8 * H(rows[k]); k--) grp.unshift(k);
    }
    const names = cols.map(() => "");
    for(const k of grp) for(const s of rows[k].segs){ const c = col(s); if(c < 0 || isPct(s)) continue;
      names[c] = /[a-zа-яё]-$/i.test(names[c]) && /^[a-zа-яё]/.test(s.t) ? names[c].slice(0, -1) + s.t : (names[c] + " " + s.t).trim(); }
    grp.forEach(k => used.add(k));
    emit.set(i, ["", ...cols.map((p, c) => names[c] ? names[c] + " " + isPct(p) : "").filter(Boolean), ""]);
  });
  const out = [];
  rows.forEach((r, i) => {
    if(used.has(i)) return;
    if(i && r.y0 - rows[i - 1].y1 > H(rows[i - 1])) out.push("");
    out.push(...(emit.get(i) || [r.segs.map(s => s.t).join(" ")]));
  });
  return out.join("\n");
}
function parseCashback(text){
  // для поиска банка: латинские двойники букв → кириллица («T-BAHK» → «т-ванк»)
  const low = String(text).replace(/[TBAHKEOPCMX]/g, ch => "ТВАНКЕОРСМХ"["TBAHKEOPCMX".indexOf(ch)]).toLowerCase();
  const items = [], seen = new Map(); let base = null, last = null, prev = "", pend = null;
  const add = (name, p) => {
    if(!(p > 0 && p <= 100) || name.length < 2) return;
    if(isBase(name) || /^((на|за) )?(все|остальн|прочие|другие|любые)/.test(norm(name))){ base = p; return; }
    const k = norm(name);
    if(seen.has(k)){ const it = seen.get(k); it.p = Math.max(it.p, p); return; }
    last = { n: name, p }; items.push(last); seen.set(k, last);
  };
  const junk = w => { const k = norm(w).replace(/й/g, "и").replace(/[^a-zа-я]/g, ""); return k.length >= 4 && OCR_UI.some(u => u.replace(/й/g, "и").includes(k)); };   // «ереити» = «перейти» без «й»
  const clean = s => {
    const t = s.split(/\s+/).filter(w => w && !junk(w));
    while(t.length && !/[a-zа-яё]{2}/i.test(t[0])) t.shift();               // значки слева: «©)», «(<)»
    while(t.length && !/[a-zа-яё]{2}/i.test(t[t.length - 1]) && !/^(в|и|с|у|к|о)$/i.test(t[t.length - 1])) t.pop();   // «®», «i)», «9» — значки справа
    // значок «i» в кружке читается как «ri)», «(i)»: короткий хвост со скобкой или латиница после кириллицы
    while(t.length > 1){ const z = t[t.length - 1];
      if(z.length <= 3 && /[^a-zа-яё0-9.]/i.test(z) || /^[a-z]+\W*$/.test(z) && /[а-яё]/i.test(t[t.length - 2])) t.pop(); else break; }   // и «never,» — кнопка, прочитанная латиницей
    return t.join(" ").replace(/^[^a-zа-яё0-9«"]+/i, "").replace(/[\s,;:—–\-]+$/, "").trim();
  };
  for(const raw of String(text).split("\n")){
    const line = raw.trim();
    if(!line){ if(!(last && OCR_PREP.test(last.n))) last = null; prev = ""; continue; }   // «М.Косметик в» — ждём продолжение и после пустой строки
    if(/\d{1,2}:\d{2}/.test(line)){ last = null; prev = ""; continue; }          // строка статуса телефона: время, заряд «85%»
    if(items.length && /партн[её]р|копим/i.test(line)) break;                    // дальше партнёры (Озон, «Копим бонусы» Сбера) — не наши категории
    const m = line.match(/(\d+(?:[.,]\d+)?)\s*[%％]/);
    if(m){
      const p = parseFloat(m[1].replace(",", "."));
      let name = clean((line.slice(0, m.index) + " " + line.slice(m.index + m[0].length))
        .replace(/(^|\s)(до|кэшбэк|кешбэк|кешбек|кэшбек|cashback|повышенный)(?=\s|$)/gi, " "));
      // начало названия на прошлой строке: «Кафе и / рестораны 7%»
      if(prev && name && (OCR_PREP.test(prev) || /^[a-zа-яё]/.test(name))) name = prev + " " + name;
      else if(prev && !name) name = prev;                                       // «Красота / 7%» — процент отдельной строкой
      last = null; prev = ""; pend = null;
      if(/^\s*(у|при|от)\s/i.test(line.slice(m.index + m[0].length))) continue;                                  // «до 30% у партнёров» — не категория
      if(!name){ pend = p; continue; }                                         // «7%», а название строкой ниже (плитки Альфы)
      add(name, p);
    } else if(pend != null){
      const name = clean(line); if(!name) continue;
      const p = pend; pend = null; add(name, p); last = null;
    } else if(last){
      // продолжение названия: прошлая строка кончилась предлогом («…в») или эта начинается с маленькой буквы
      const first = (line.match(/[a-zа-яё]+/i) || [""])[0];
      const add = clean(line);
      if(!add) continue;                                                       // обрывок кнопки — продолжение может быть ниже
      if(OCR_PREP.test(last.n) || /^[a-zа-яё]/.test(first)){ seen.delete(norm(last.n)); last.n += " " + add; seen.set(norm(last.n), last); prev = ""; }
      else prev = /^[A-ZА-ЯЁ]/.test(first) ? add : "";
      last = null;
    } else {
      const first = (line.match(/[a-zа-яё]+/i) || [""])[0];
      prev = /^[A-ZА-ЯЁ]/.test(first) ? clean(line) : "";
    }
  }
  for(const it of items){ it.n = it.n.split(" ").filter((w, k, a) => !k || norm(w) !== norm(a[k - 1])).join(" ");   // «в в» после склейки
    it.n = it.n.replace(OCR_PREP, "").trim(); it.n = it.n[0].toUpperCase() + it.n.slice(1); }
  const mi = OCR_MONTHS.findIndex(r => new RegExp("(^|[^а-яё])" + r).test(low));
  const low0 = String(text).toLowerCase();
  const bank = (OCR_BANKS.find(([r]) => r.test(low) || r.test(low0)) || [])[1] || "";
  return { items, base, month: mi, bank };
}
if(typeof module !== "undefined") module.exports = { parseCashback, layoutText };

// Дикси: зелёные галочки справа означают выбранные категории, оранжевые плюсы — нет.
// Светлый фон галочки не учитываем; берём только насыщенные зелёные пиксели.
function selectedDixyRows(image){
  const {width:w, height:h, data}=image, rows=[];
  const left=Math.floor(w*.85), right=Math.ceil(w*.96);
  let first=-1, last=-1, count=0, minX=w, maxX=0;
  function finish(){
    if(first<0) return;
    const dy=last-first+1, dx=maxX-minX+1;
    if(dy>=w*.009 && dy<=w*.065 && dx>=w*.012 && dx<=w*.065 && count>=w*w*.00009) rows.push(Math.round((first+last)/2));
    first=-1; last=-1; count=0; minX=w; maxX=0;
  }
  for(let y=0;y<h;y++){
    let hits=0, lo=w, hi=0;
    for(let x=left;x<right;x++){
      const i=(y*w+x)*4, r=data[i], g=data[i+1], b=data[i+2];
      if(g>=135 && g-r>=25 && g-b>=75 && r<=190 && b<=120){ hits++; lo=Math.min(lo,x); hi=Math.max(hi,x); }
    }
    if(hits>=Math.max(2,Math.floor(w*.002))){
      if(first>=0 && y-last>Math.max(2,Math.floor(w*.003))) finish();
      if(first<0) first=y;
      last=y; count+=hits; minX=Math.min(minX,lo); maxX=Math.max(maxX,hi);
    }
  }
  finish();
  return rows;
}

// Исключаем картинку слева и знак выбора справа; инвертируем только оранжевую плашку ставки.
function prepareDixyCrop(img, y){
  const w=img.width, half=Math.round(w*.068);
  const x0=Math.round(w*.17), x1=Math.round(w*.85), y0=Math.max(0,y-half), y1=Math.min(img.height,y+half);
  const cv=document.createElement("canvas"); cv.width=x1-x0; cv.height=y1-y0;
  const g=cv.getContext("2d"); g.drawImage(img,x0,y0,cv.width,cv.height,0,0,cv.width,cv.height);
  const pixels=g.getImageData(0,0,cv.width,cv.height), a=pixels.data;
  let l=cv.width,r=-1,t=cv.height,b=-1;
  for(let yy=0;yy<Math.min(cv.height,half);yy++) for(let xx=0;xx<Math.min(cv.width,Math.round(w*.18));xx++){
    const i=(yy*cv.width+xx)*4;
    if(a[i]>200 && a[i+1]>65 && a[i+1]<190 && a[i+2]<100 && a[i]-a[i+1]>40){
      l=Math.min(l,xx); r=Math.max(r,xx); t=Math.min(t,yy); b=Math.max(b,yy);
    }
  }
  if(r>=l && b>=t){
    for(let yy=t;yy<=b;yy++) for(let xx=l;xx<=r;xx++){
      const i=(yy*cv.width+xx)*4, v=255-a[i+2]; a[i]=a[i+1]=a[i+2]=v;
    }
    g.putImageData(pixels,0,0);
  }
  return cv;
}

function parseDixyRow(text){
  const raw=String(text||"");
  const rates=[...raw.matchAll(/(\d+(?:[.,]\d+)?)\s*[%％]/g)];
  if(rates.length!==1) return null;
  const m=rates[0], p=Number(m[1].replace(",","."));
  const n=raw.slice(m.index+m[0].length).replace(/\s+/g," ").trim().replace(/^[^\p{L}\d]+/u,"").trim();
  return p>0 && p<=100 && /\p{L}{2}/u.test(n) ? {n,p} : null;
}

async function scanDixyCashback(file, onStep){
  onStep?.("load",0);
  const img=await ocrImage(file,false);
  const rows=selectedDixyRows(img.getContext("2d").getImageData(0,0,img.width,img.height));
  if(!rows.length) return {items:[], detected:0};
  const worker=await ocrGetWorker(), items=[];
  for(let i=0;i<rows.length;i++){
    onStep?.("read",i/rows.length);
    const {data}=await worker.recognize(prepareDixyCrop(img,rows[i]));
    const item=parseDixyRow(data.text);
    if(item) items.push(item);
  }
  onStep?.("read",1);
  return {items, detected:rows.length};
}

// X5: проценты выбранных категорий находятся в широких зелёных плашках справа.
function x5Badges(image){
  const {width:w,height:h,data}=image, rows=[];
  const left=Math.floor(w*.78),right=Math.ceil(w*.95);
  let top=-1,bottom=-1,minX=w,maxX=0,count=0;
  function finish(){
    if(top<0) return;
    const dx=maxX-minX+1,dy=bottom-top+1;
    if(dx>=w*.085 && dx<=w*.18 && dy>=w*.035 && dy<=w*.085 && count>=w*w*.0025) rows.push({left:minX,right:maxX,top,bottom});
    top=-1; bottom=-1; minX=w; maxX=0; count=0;
  }
  for(let y=Math.floor(w*.22);y<h;y++){
    let hits=0,lo=w,hi=0;
    for(let x=left;x<right;x++){
      const i=(y*w+x)*4,r=data[i],g=data[i+1],b=data[i+2];
      if(g>=105 && g-r>=35 && g-b>=35 && r<=135 && b<=145){ hits++; lo=Math.min(lo,x); hi=Math.max(hi,x); }
    }
    if(hits>=w*.035){
      if(top>=0 && y-bottom>Math.max(2,Math.floor(w*.003))) finish();
      if(top<0) top=y;
      bottom=y; minX=Math.min(minX,lo); maxX=Math.max(maxX,hi); count+=hits;
    }
  }
  finish();
  return rows;
}

// Заголовки ограничивают импорт текущим экраном, а не предложениями других магазинов.
function x5Section(lines,offset,height){
  let start=null,end=height;
  for(const line of lines||[]){
    const text=String(line.text||"").replace(/\s+/g," ").trim();
    if(/любимые\s+категори[ия]/iu.test(text) && line.bbox) start=offset+line.bbox.y1;
    if(/в\s+других\s+магазин|дополнительный\s*кешб/iu.test(text) && line.bbox) end=Math.min(end,offset+line.bbox.y0);
  }
  return start!=null && start<end ? {start,end} : null;
}

function x5Crop(img,x0,y0,x1,y1,rate=false){
  x0=Math.max(0,Math.floor(x0)); y0=Math.max(0,Math.floor(y0));
  x1=Math.min(img.width,Math.ceil(x1)); y1=Math.min(img.height,Math.ceil(y1));
  const pad=rate?12:0,cv=document.createElement("canvas");
  cv.width=Math.max(1,x1-x0)+pad*2; cv.height=Math.max(1,y1-y0)+pad*2;
  const g=cv.getContext("2d"); g.fillStyle="#fff"; g.fillRect(0,0,cv.width,cv.height);
  g.drawImage(img,x0,y0,x1-x0,y1-y0,pad,pad,x1-x0,y1-y0);
  if(rate){
    const d=g.getImageData(pad,pad,x1-x0,y1-y0),a=d.data;
    for(let i=0;i<a.length;i+=4){ const v=a[i]>170?0:255; a[i]=a[i+1]=a[i+2]=v; }
    g.putImageData(d,pad,pad);
  }
  return cv;
}

function parseX5Row(nameText,rateText){
  const rates=[...String(rateText||"").matchAll(/(\d+(?:[.,]\d+)?)\s*[%％]/g)];
  if(rates.length!==1) return null;
  const p=Number(rates[0][1].replace(",","."));
  let n=String(nameText||"").replace(/\s+/g," ").trim().replace(/^[^\p{L}\d]+/u,"").replace(/\s+и\s+на\s+товары\s+со\s+скидкой.*$/iu,"").trim();
  if(/секретная\s+категория|раскрутите|в\s+других\s+магазин|дополнительный\s+кешб/iu.test(n)) return null;
  if(/^новый\s+год\s+вкуснее\s+с\s+шоколадом[!.\s]*$/iu.test(n)) n="Шоколад";
  return p>0 && p<=100 && /\p{L}{2}/u.test(n) ? {n,p} : null;
}

async function scanX5Cashback(file,onStep){
  onStep?.("load",0);
  const img=await ocrImage(file,false),w=img.width;
  const badges=x5Badges(img.getContext("2d").getImageData(0,0,w,img.height));
  if(!badges.length) return {items:[],detected:0};
  const worker=await ocrGetWorker(),offset=Math.floor(w*.12);
  const overview=await worker.recognize(x5Crop(img,w*.03,offset,w*.78,img.height-w*.13));
  const section=x5Section(overview.data.lines,offset,img.height);
  if(!section) return {items:[],detected:0};
  const rows=badges.filter(b=>b.top>=section.start && b.bottom<section.end),items=[];
  for(let i=0;i<rows.length;i++){
    onStep?.("read",i/rows.length);
    const b=rows[i],y=(b.top+b.bottom)/2,dx=b.right-b.left,dy=b.bottom-b.top;
    const name=await worker.recognize(x5Crop(img,w*.17,y-w*.06,b.left-w*.012,y+w*.052));
    const rate=await worker.recognize(x5Crop(img,b.left+dx*.32,b.top+dy*.12,b.right-dx*.05,b.bottom-dy*.12,true));
    const item=parseX5Row(name.data.text,rate.data.text);
    if(item) items.push(item);
  }
  onStep?.("read",1);
  return {items,detected:rows.length};
}
