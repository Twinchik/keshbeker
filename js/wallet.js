// Кешбекер — Кошелёк: отрисовка карт, популярные запросы, перетаскивание, клики, подсказки поиска.
// Файлы из js/ подключаются в index.html по порядку и делят общие переменные.

/* ---------- render ---------- */
const PHOTO_SHEEN="linear-gradient(180deg,rgba(0,0,0,.55),rgba(0,0,0,.12) 38%,rgba(0,0,0,.12) 62%,rgba(0,0,0,.6))";
// у карты с фото фон — само фото, поверх лёгкое затемнение, чтобы читались проценты
// Фото карты хранится строкой data:… на сотни килобайт. Если вставлять её в CSS-переменную,
// браузер разбирает её заново при каждом пересчёте стилей, и анимация карт подвисает.
// Поэтому один раз превращаем фото в короткую blob:-ссылку и подставляем уже её.
const photoUrls=new Map();
function photoUrl(src){
  if(!/^data:/.test(src||"")) return src;
  let u=photoUrls.get(src);
  if(!u){
    try{
      const i=src.indexOf(","), meta=src.slice(5,i);
      const raw=/;base64/.test(meta) ? atob(src.slice(i+1)) : decodeURIComponent(src.slice(i+1));
      const bytes=new Uint8Array(raw.length); for(let k=0;k<raw.length;k++) bytes[k]=raw.charCodeAt(k);
      u=URL.createObjectURL(new Blob([bytes],{type:meta.split(";")[0]||"image/jpeg"}));
    }catch{ u=src; }
    photoUrls.set(src,u);
  }
  return u;
}
function cardVars(c){ return c.photo ? `--c-bg:url(${photoUrl(c.photo)});--c-ink:#fff;--c-sheen:${PHOTO_SHEEN}`
  : c.custom ? `--c-bg:${c.custom.bg};--c-ink:${c.custom.ink};--c-sheen:radial-gradient(90% 120% at 110% -10%,rgba(255,255,255,.18),transparent 60%)`
  : styleVars(c.style); }
// свой цвет карты: style хранится как "#rrggbb" — карта красится ровно в него, цвет текста подбираем сами
const isOwnColor = st => /^#[0-9a-f]{6}$/i.test(st||"");
function ownStyle(hex){
  const n=parseInt(hex.slice(1),16), rgb=[n>>16&255,n>>8&255,n&255];
  const mix=(t,k)=>"#"+rgb.map(v=>Math.round(v+(t-v)*k).toString(16).padStart(2,"0")).join("");
  const lum=rgb.map(v=>{ v/=255; return v<=.03928?v/12.92:((v+.055)/1.055)**2.4; }), L=.2126*lum[0]+.7152*lum[1]+.0722*lum[2];
  const light=L>.45;
  return { bg:hex, ink: light ? mix(0,.82) : "#fff", sheen:"none" };   // ровно выбранный цвет, без градиента и блика
}
function styleVars(st){ const s=isOwnColor(st) ? ownStyle(st) : (STYLES[st]||STYLES.graphite); return `--c-bg:${s.bg};--c-ink:${s.ink};--c-sheen:${s.sheen||"radial-gradient(90% 120% at 110% -10%,rgba(255,255,255,.18),transparent 60%)"}`; }
function topItems(card){ return [...(card.items||[])].sort((a,b)=>b.p-a.p); }

/* ---------- что ищут чаще всего ---------- */
// счётчики поисков хранятся в записи "_profile" (там же, где аватарка) и синхронизируются между устройствами
const HALF_LIFE_DAYS=30;
function searchStats(){ return (allCards.find(c=>c.id==="_profile")||{}).searchStats||{}; }
function searchScore(name){
  const st=searchStats()[norm(name)]; if(!st) return 0;
  const age=(Date.now()-(st.t||0))/864e5;
  return st.c*Math.pow(.5, age/HALF_LIFE_DAYS);
}
let statsSaveT=null, lastCounted="";
function recordSearch(name){
  const k=norm(name); if(!k || k===lastCounted) return; lastCounted=k;
  const prof={...(allCards.find(c=>c.id==="_profile")||{id:"_profile"}), id:"_profile"};
  const st={...(prof.searchStats||{})}; const cur=st[k]||{c:0};
  st[k]={c:cur.c+1, t:Date.now()};
  // не храним бесконечно: оставляем 60 самых популярных
  const keys=Object.keys(st); if(keys.length>60){ keys.sort((a,b)=>st[a].c-st[b].c).slice(0,keys.length-60).forEach(x=>delete st[x]); }
  prof.searchStats=st; putCard(prof);
  clearTimeout(statsSaveT); statsSaveT=setTimeout(()=>{ const d=allCards.find(c=>c.id==="_profile"); if(d) store?.save(d); },2000);
}
// засчитываем поиск, когда понятно, что нашлось: выбор кнопки/подсказки или пауза в наборе
let typeT=null;
function countCurrentSearch(){
  const rk=ranking(); const top=rk&&rk.list[0];
  if(top && !top.base && top.item) recordSearch(top.item.n);
  metricsSearch("cards");
}

function renderChips(){
  const m = new Map();
  for (const c of cards) for (const it of [...(c.items||[]),...(c.shops||[])]) { if(isBase(it.n) || it.p==null) continue; const k=norm(it.n); const cur=m.get(k); if(!cur||it.p>cur.p) m.set(k,{n:it.n,p:it.p}); }
  // сначала то, что ищешь чаще всего (свежие поиски весят больше), потом — по проценту
  const list=[...m.values()].map(x=>({...x,pop:searchScore(x.n)})).sort((a,b)=>b.pop-a.pop || b.p-a.p).slice(0,18);
  $("#chips").innerHTML = list.map(x=>`<button type="button" class="chip${norm(x.n)===norm(query)?" on":""}${x.pop>0?" hot":""}" data-q="${esc(x.n)}">${esc(x.n)} <b>${fmtP(x.p)}</b></button>`).join("");
  $("#chips").hidden = !list.length;
}

function renderAnswer(rk){
  const box=$("#answerBox");
  if(!rk){ box.innerHTML=""; return; }
  // только банковский кешбек: бонусы и любимые категории магазинов — во вкладке «Магазины»
  // пояснения про MCC-код ("Befree обычно проходит как…") не показываем — только ответ, какой картой платить
  const extra = "";
  const top=rk.list[0];
  if(!top){ box.innerHTML=""; return; }
  if(top.base){
    box.innerHTML = top.item
      ? `<button type="button" class="answer none" data-id="${top.card.id}"><span class="pct">${fmtP(top.p)}</span><span class="txt"><small>Нет такой категории</small><strong>${esc(top.card.bank)}</strong><span>лучший кешбек на «Всё остальное»</span></span></button>`
      : `<div class="answer none"><span class="pct">0%</span><span class="txt"><small>Ничего не нашлось</small><strong>«${esc(query)}» нет ни на одной карте</strong><span>Добавь категорию в карту, магазин во вкладке «Магазины» или проверь название</span></span></div>`;
    box.innerHTML += extra;
    return;
  }
  const second = rk.list[1] && !rk.list[1].base ? ` · следом ${esc(rk.list[1].card.bank)} ${fmtP(rk.list[1].p)}` : "";
  box.innerHTML = `<button type="button" class="answer" data-id="${top.card.id}"><span class="pct">${fmtP(top.p)}</span><span class="txt"><small>Плати этой картой</small><strong>${esc(top.card.bank)}</strong><span>${esc(top.item.n)}${top.item.shop?" · магазин":""}${second}</span></span></button>` + extra;
}

function cardHTML(c, rk, isBest){
  const r = rk && rk.list.find(x=>x.card.id===c.id);
  const items = topItems(c);
  const maxP = items.length ? items[0].p : 0;
  let right;
  if (r) right = r.item ? `<span class="lbl">${esc(r.base?"всё остальное":r.item.n)}</span><span class="big">${fmtP(r.p)}</span>` : `<span class="lbl">нет</span>`;
  else right = items.length ? `<span class="lbl">${items.length} кат.</span><span class="big">до ${fmtP(maxP)}</span>` : `<span class="tag">пусто</span>`;
  const shown = items.slice(0,6);
  const hitSet = r && r.item && !r.item.shop ? r.item : null;
  const stale = c.month && c.month!==nowMonth();
  return `<div class="strip"><span class="bank">${esc(c.bank||"Карта")}</span><span class="strip-r">${right}</span></div>
  <div class="face"><div class="emv" aria-hidden="true"></div>
    <ul class="grid">${shown.map(it=>`<li class="${it===hitSet?"hit":""}"><b>${fmtP(it.p)}</b><span>${esc(it.n)}</span></li>`).join("") || `<li><span>Нажми «Изменить», чтобы добавить кешбек</span></li>`}${items.length>6?`<li><span>ещё ${items.length-6}…</span></li>`:""}</ul>
    <div class="foot"><span class="foot-l">${c.next&&c.next.month===addMonth(nowMonth())?`<span class="ready">${esc(monthOnly(c.next.month))} готов</span>`:`<span class="ready no">${esc(monthOnly(addMonth(nowMonth())))} не выбран</span>`}${c.label?`<span>${esc(c.label)}</span>`:""}</span>${stale?`<span class="stale">за ${esc(monthName(c.month))}</span>`:`<span>${esc(monthName(c.month))}</span>`}</div>
  </div>`;
}

let lastOrder = [];
function render(){
  if(view==="shops") renderShops();
  const rk = ranking();
  renderChips(); renderAnswer(rk);
  const tn=allCards.filter(c=>c.deletedAt).length; $("#trashBtn").hidden=!tn; $("#trashCount").textContent=tn;
  $("#qClear").hidden = !query;
  const wallet=$("#wallet");
  if(!cards.length){
    wallet.style.height="auto";
    wallet.innerHTML=`<button type="button" class="card empty" id="emptyAdd"><b>+ Добавить первую карту</b><span>Помогу за минуту: выбери банк и загрузи скриншот кешбека из его приложения</span></button>`;
    $("#detail").innerHTML=""; return;
  }
  wallet.querySelector(".empty")?.remove();
  const ordered = rk ? rk.list.map(x=>x.card) : [...cards].sort((a,b)=>(a.order??0)-(b.order??0));
  // stack: best match goes to the front (last = fully visible)
  const stack = rk ? [...ordered].reverse() : ordered;
  const bestId = rk && rk.list[0] && !rk.list[0].base ? rk.list[0].card.id : null;
  const seen = new Set();
  for (const c of stack){
    seen.add(c.id);
    let el = wallet.querySelector(`[data-card="${c.id}"]`);
    if(!el){ el=document.createElement("div"); el.className="card"; el.dataset.card=c.id; el.tabIndex=0; el.setAttribute("role","button"); wallet.appendChild(el); el.style.transform=`translateY(${wallet.offsetHeight||0}px)`; }
    el.classList.toggle("photo", !!c.photo);
    // перерисовываем карту, только если она правда изменилась: иначе во время анимации
    // браузер заново разбирает фото всех карт, и карта «подвисает», а потом прыгает
    const vars = cardVars(c);
    if(el._vars!==vars){ el._vars=vars; el.setAttribute("style", vars + (el.style.transform?`;transform:${el.style.transform}`:"")); }
    el.setAttribute("aria-label", `${c.bank}. ${selected===c.id?"Убрать обратно":"Достать карту"}`);
    const html = cardHTML(c, rk, c.id===bestId);
    if(el._html!==html){ el._html=html; el.innerHTML = html; }
    el.classList.toggle("best", c.id===bestId && !selected);
    const rr = rk && rk.list.find(x=>x.card.id===c.id);
    el.classList.toggle("dim", !!(rk && rr && rr.base && bestId));
  }
  wallet.querySelectorAll("[data-card]").forEach(el=>{ if(!seen.has(el.dataset.card)) el.remove(); });
  if (selected && !cards.some(c=>c.id===selected)) selected=null;
  layout(stack);
  renderDetail();
}

let currentStack=[];
// Пока карты едут обратно в стопку, не снимаем обрезку кошелька: на айфоне снятие
// clip-path в момент старта пересобирает слои, и анимация сначала стоит, а потом прыгает.
let clipHoldUntil=0;
function layout(stack=currentStack, animateId=null, back=false){
  currentStack=stack;
  const wallet=$("#wallet"); const W=wallet.clientWidth; if(!W) return;
  // карт нет — в кошельке только пунктирная кнопка «Добавь первую карту», высота по ней
  if(!stack.length){ wallet.style.height="auto"; wallet.style.clipPath="none"; return; }
  const H=W/1.586, peek=Math.round(Math.min(64,Math.max(48,W*.135))); lastPeek=peek;
  // меняем переменную, только если она другая: её смена заставляет браузер пересчитать стили всех карт (с фото это долго)
  if(wallet.style.getPropertyValue("--peek")!==peek+"px") wallet.style.setProperty("--peek",peek+"px");
  const pos={};
  if(!selected){
    stack.forEach((c,i)=>pos[c.id]={y:i*peek,s:1,z:i+1});
    wallet.style.height=((stack.length-1)*peek+H)+"px";
  } else {
    const rest=stack.filter(c=>c.id!==selected);
    pos[selected]={y:0,s:1,z:200};
    const gap=22, step=Math.max(14,Math.min(26,W*.05));
    rest.forEach((c,j)=>pos[c.id]={y:H+gap+j*step, s:.94, z:j+1});
    wallet.style.height=(rest.length? H+gap+(rest.length-1)*step+peek*.9 : H)+"px";
  }
  const MOTION_MS=800, ease="cubic-bezier(.42,0,.25,1)";
  const moving=!!animateId && !reduce;
  if(back && moving) clipHoldUntil=performance.now()+MOTION_MS;
  const holdClip = !selected && performance.now()<clipHoldUntil;
  if(!holdClip) wallet.style.clipPath = selected ? "inset(-400px -80px 0 -80px)" : "none";
  else setTimeout(()=>{ if(!selected && performance.now()>=clipHoldUntil) wallet.style.clipPath="none"; }, clipHoldUntil-performance.now()+20);
  // Снимаем фактические позиции всех карт до записи новых: быстрое повторное нажатие не вызывает скачка.
  const from={}, elements=wallet.querySelectorAll("[data-card]");
  if(moving) for(const el of elements){
    const style=getComputedStyle(el);
    from[el.dataset.card]={transform:style.transform,z:style.zIndex};
  }
  for(const el of elements){
    const p=pos[el.dataset.card]; if(!p) continue;
    const to=`translateY(${p.y}px) scale(${p.s})`;
    if(!moving){
      // render() и ResizeObserver не должны прерывать уже идущую анимацию с той же целью.
      if(el._walletMotion && el.style.transform===to && el.style.zIndex===String(p.z)) continue;
      if(el._walletMotion){ el._walletMotion.cancel(); el._walletMotion=null; }
      el.style.transition=""; el.style.zIndex=p.z; el.style.transform=to; continue;
    }
    const f=from[el.dataset.card], initial=f.transform==="none"?"none":f.transform;
    el.getAnimations().forEach(a=>a.cancel());
    el.style.transition="none"; el.style.zIndex=p.z; el.style.transform=to;
    let frames=[{transform:initial},{transform:to}];
    if(animateId===el.dataset.card){
      if(back){
        // Сразу правильный слой: передняя карта естественно перекрывает возвращаемую.
        frames=[{transform:initial,offset:0},{transform:"translateY(-12px) translateX(8%) rotate(-3deg) scale(1.025)",offset:.28},{transform:`translateY(${p.y*.36}px) translateX(4%) rotate(-1.5deg) scale(1.01)`,offset:.65},{transform:to,offset:1}];
      }else{
        const y=f.transform==="none"?0:new DOMMatrixReadOnly(f.transform).m42;
        const lift=`translateY(${Math.max(-40,y-70)}px) translateX(8%) rotate(-3deg) scale(1.04)`;
        frames=[{transform:initial,zIndex:f.z,offset:0},{transform:lift,zIndex:f.z,offset:.49},{transform:lift,zIndex:p.z,offset:.50},{transform:to,zIndex:p.z,offset:1}];
      }
    }
    const motion=el.animate(frames,{duration:MOTION_MS,easing:ease});
    el._walletMotion=motion;
    motion.onfinish=()=>{ if(el._walletMotion===motion){ el.style.transition=""; el._walletMotion=null; } };
  }
}

function renderDetail(){
  const box=$("#detail");
  const c=cards.find(x=>x.id===selected);
  if(!c){
    box.innerHTML=`<p class="hint">Нажми на карту, чтобы достать её. Зажми карту и перетащи, чтобы поменять порядок. Ищи категорию сверху — лучшая карта встанет вперёд.</p>`;
    return;
  }
  const items=topItems(c); const max=Math.max(10,...items.map(i=>i.p));
  const stale=c.month && c.month!==nowMonth();
  const upd=c.updatedAt? relTime(c.updatedAt):"";
  box.innerHTML=`<div class="panel">
    <div class="panel-h"><div><h2>${esc(c.bank)}</h2><p>${esc(monthName(c.month))}${upd?" · обновлено "+upd:""}</p></div>
      <div class="card-actions"><button class="btn" type="button" data-edit="${c.id}"><span aria-hidden="true">%</span> Изменить кешбек</button><button class="btn" type="button" data-settings="${c.id}" aria-label="Настройки карты" title="Настройки карты"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/><circle cx="12" cy="12" r="7"/></svg></button></div></div>
    ${stale?`<p class="note" style="color:var(--warn)">Категории за ${esc(monthName(c.month))}. Начался новый месяц — обнови кешбек.</p>`:""}
    <ul class="rows">${rowsHTML(items,max)}</ul>
    ${c.next ? `<div class="nextbox"><h4><span>С 1 ${esc(genMonth(c.next.month))}</span><button class="btn" type="button" data-editnext="${c.id}">Изменить</button></h4><ul class="rows">${rowsHTML(topItems({items:c.next.items}),max)}</ul></div>`
      : `<div class="nextbox"><h4><span>${esc(cap(monthOnly(addMonth(nowMonth()))))} ещё не выбран</span><button class="btn" type="button" data-editnext="${c.id}">Выбрать</button></h4>${new Date().getDate()>=20?`<p class="note" style="margin:0">Конец месяца — самое время выбрать категории на ${esc(monthOnly(addMonth(nowMonth())))}. Они включатся сами 1-го числа.</p>`:""}</div>`}
  </div>`;
}
const cap = t => t ? t[0].toUpperCase()+t.slice(1) : t;
const GEN = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
const genMonth = m => { const [,mm]=String(m||"").split("-"); return mm ? GEN[+mm-1] : ""; };
function rowsHTML(items,max){ return items.map(it=>`<li class="row"><span class="n"><span>${esc(it.n)}</span></span><span class="p">${fmtP(it.p)}</span><span class="bar"><i style="width:${Math.min(100,it.p/max*100)}%"></i></span></li>`).join("") || `<li class="hint">Кешбек пока не добавлен</li>`; }
function relTime(ts){
  const d=new Date(ts), n=new Date(); const days=Math.floor((new Date(n.toDateString())-new Date(d.toDateString()))/864e5);
  if(days<=0) return "сегодня"; if(days===1) return "вчера"; return d.toLocaleDateString("ru-RU",{day:"numeric",month:"long"});
}

/* ---------- перестановка карт: зажать и перетащить ---------- */
let lastPeek=56, suppressClick=false, drag=null;
const HOLD_MS=420, MOVE_TOL=8;
function canReorder(){ return !query && !selected && cards.length>1 && !editing; }
function dragLayout(){
  const {order,id,y}=drag;
  const n=order.length, target=Math.max(0,Math.min(n-1,Math.round(y/lastPeek)));
  const rest=order.filter(x=>x!==id); rest.splice(target,0,id); drag.target=rest;
  rest.forEach((cid,i)=>{
    const el=document.querySelector(`#wallet [data-card="${cid}"]`); if(!el) return;
    if(cid===id){ el.style.zIndex=999; el.style.transform=`translateY(${y}px) scale(1.03)`; }
    else { el.style.zIndex=i+1; el.style.transform=`translateY(${i*lastPeek}px)`; }
  });
}
$("#wallet").addEventListener("pointerdown",e=>{
  const el=e.target.closest("#wallet [data-card]"); if(!el || !canReorder() || (e.pointerType==="mouse" && e.button!==0)) return;
  const start={x:e.clientX,y:e.clientY};
  const order=currentStack.map(c=>c.id);
  const idx=order.indexOf(el.dataset.card); if(idx<0) return;
  const pending={el,start,pid:e.pointerId,timer:null};
  const cancel=()=>{ clearTimeout(pending.timer); window.removeEventListener("pointermove",pre); window.removeEventListener("pointerup",cancel); window.removeEventListener("pointercancel",cancel); };
  const isMouse=e.pointerType==="mouse";
  if(isMouse) e.preventDefault();   // мышью: не начинаем выделение текста
  const pre=ev=>{ if(Math.hypot(ev.clientX-start.x,ev.clientY-start.y)>MOVE_TOL){ cancel(); if(isMouse) beginDrag(); } };
  window.addEventListener("pointermove",pre); window.addEventListener("pointerup",cancel); window.addEventListener("pointercancel",cancel);
  const beginDrag=()=>{
    try{ navigator.vibrate?.(12); }catch{}
    drag={id:el.dataset.card, order, y:idx*lastPeek, offset:start.y-idx*lastPeek, el};
    el.classList.add("dragging"); document.body.classList.add("reordering");
    try{ window.getSelection()?.removeAllRanges(); }catch{}
    try{ el.setPointerCapture(e.pointerId); }catch{}
    dragLayout();
    const move=ev=>{ if(!drag) return; ev.preventDefault();
      const max=(order.length-1)*lastPeek;
      drag.y=Math.max(-lastPeek*.5, Math.min(max+lastPeek*.5, ev.clientY-drag.offset)); dragLayout(); };
    const end=()=>{ window.removeEventListener("pointermove",move); window.removeEventListener("pointerup",end); window.removeEventListener("pointercancel",end);
      finishDrag(); };
    window.addEventListener("pointermove",move,{passive:false}); window.addEventListener("pointerup",end); window.addEventListener("pointercancel",end);
  };
  pending.timer=setTimeout(()=>{ cancel(); beginDrag(); },HOLD_MS);
});
// пока карта «в руке», страница не прокручивается
$("#wallet").addEventListener("touchmove",e=>{ if(drag) e.preventDefault(); },{passive:false});
$("#wallet").addEventListener("selectstart",e=>e.preventDefault());
$("#wallet").addEventListener("contextmenu",e=>{ if(e.target.closest("[data-card]")) e.preventDefault(); });
// пока новый порядок сохраняется по одной карте, база может прислать промежуточное состояние —
// держим новый порядок, пока база не подтвердит его целиком
let orderOverride=null, overrideTimer=null;
function applyOrderOverride(list){
  if(!orderOverride) return list;
  let allMatch=true;
  const out=list.map(c=>{ if(c.id in orderOverride){ if(c.order!==orderOverride[c.id]) allMatch=false; return {...c,order:orderOverride[c.id]}; } return c; });
  if(allMatch){ orderOverride=null; clearTimeout(overrideTimer); }
  return out;
}
async function finishDrag(){
  if(!drag) return;
  const {el,target,order}=drag; drag=null; suppressClick=true; setTimeout(()=>suppressClick=false,400);
  el.classList.remove("dragging"); document.body.classList.remove("reordering");
  const newOrder=target||order;
  const changed=[];
  newOrder.forEach((id,i)=>{ const c=cards.find(x=>x.id===id); if(c && c.order!==i){ const u={...c,order:i,updatedAt:c.updatedAt}; changed.push(u); } });
  if(changed.length){
    orderOverride={...(orderOverride||{})}; changed.forEach(u=>orderOverride[u.id]=u.order);
    clearTimeout(overrideTimer); overrideTimer=setTimeout(()=>{ orderOverride=null; },20000);
  }
  changed.forEach(putCard);
  render();
  for(const u of changed) await store?.save(u);
}

// Safari на айфоне игнорирует запрет масштабирования в meta — гасим жест щипка вручную
["gesturestart","gesturechange","gestureend"].forEach(ev=>document.addEventListener(ev,e=>e.preventDefault(),{passive:false}));
document.addEventListener("touchmove",e=>{ if(e.touches&&e.touches.length>1) e.preventDefault(); },{passive:false});

/* ---------- interactions ---------- */
function toggleCard(id){
  const prev=selected;
  selected = selected===id ? null : id;
  document.querySelectorAll("[data-card]").forEach(el=>el.classList.toggle("best", false));
  layout(currentStack, selected?id:prev, !selected && !!prev);
  if(!selected && prev) render(); else renderDetail();
  if(selected) $("#wallet").scrollIntoView({behavior:reduce?"auto":"smooth",block:"nearest"});
}
$("#wallet").addEventListener("click",e=>{
  if(suppressClick){ suppressClick=false; return; }
  if(e.target.closest("#emptyAdd")) return openEditor(null);
  const el=e.target.closest("[data-card]"); if(el) toggleCard(el.dataset.card);
});
$("#wallet").addEventListener("keydown",e=>{ const el=e.target.closest("[data-card]"); if(el&&(e.key==="Enter"||e.key===" ")){e.preventDefault();toggleCard(el.dataset.card);} });
$("#detail").addEventListener("click",e=>{
  const settings=e.target.closest("[data-settings]"); if(settings) return openEditor(cards.find(c=>c.id===settings.dataset.settings),"cur","settings"); const ed=e.target.closest("[data-edit]"); if(ed) return openEditor(cards.find(c=>c.id===ed.dataset.edit));
  const en=e.target.closest("[data-editnext]"); if(en) return openEditor(cards.find(c=>c.id===en.dataset.editnext),"next");
  if(e.target.closest("[data-close]")) toggleCard(selected);
});
$("#answerBox").addEventListener("click",e=>{ const a=e.target.closest("[data-id]"); if(a && selected!==a.dataset.id) toggleCard(a.dataset.id); });
$("#chips").addEventListener("click",e=>{ const b=e.target.closest("[data-q]"); if(!b) return; query = norm(query)===norm(b.dataset.q) ? "" : b.dataset.q; $("#q").value=query; selected=null;
  clearTimeout(typeT); if(query){ lastCounted=""; recordSearch(b.dataset.q); } render(); if(query) metricsSearch("cards"); });
$("#q").addEventListener("input",e=>{ query=e.target.value; selected=null; if(!query.trim()) lastCounted=""; render(); drawSuggest();
  clearTimeout(typeT); if(query.trim().length>=3) typeT=setTimeout(countCurrentSearch,1800); });
/* ---------- подсказки в поиске ---------- */
let sugItems=[], sugIdx=-1;
function suggestions(q){
  const nq=norm(q); if(!nq) return [];
  const m=new Map();
  const add=(n,p,bank,kind)=>{ const k=norm(n); const cur=m.get(k);
    if(!cur) m.set(k,{n,p,bank,kind}); else if(p!=null && (cur.p==null || p>cur.p)) m.set(k,{n,p,bank,kind:cur.kind==="shop"?"shop":kind}); };
  for(const c of cards){ for(const it of c.items||[]) if(!isBase(it.n)) add(it.n,it.p,c.bank,"cat"); for(const sh of c.shops||[]) add(sh.n,sh.p,c.bank,"shop"); }
  // только то, что сам пользователь вписал в банковские карты
  const terms=expand(q);
  const out=[];
  const own=new Set([...m.keys()]);
  for(const x of m.values()){ const n=norm(x.n);
    let score = n.startsWith(nq)?3 : n.split(/[\s-]+/).some(w=>w.startsWith(nq))?2.5 : (nq.length>=2 && n.includes(nq))?2 : (nq.length>=3 && x.p!=null && matches(x,terms))?1 : 0;
    if(!score) continue; out.push({...x,score}); }
  out.sort((a,b)=> b.score-a.score || ((b.p??-1)-(a.p??-1)) || a.n.localeCompare(b.n,"ru"));
  // сети магазинов: «Ростикс → Фастфуд», если такая категория есть на твоих картах
  const mer=merchantSuggestions(q).filter(x=>!own.has(norm(x.n)));
  return [...out.slice(0,7-Math.min(3,mer.length)), ...mer.slice(0,3)];
}
function hl(name,q){ const i=norm(name).indexOf(norm(q)); if(i<0||!q) return esc(name); return esc(name.slice(0,i))+"<mark>"+esc(name.slice(i,i+q.length))+"</mark>"+esc(name.slice(i+q.length)); }
function drawSuggest(){
  const q=$("#q").value.trim(), box=$("#suggest");
  sugItems = document.activeElement===$("#q") ? suggestions(q) : [];
  // если уже введено точно название — подсказка не нужна
  if(sugItems.length===1 && norm(sugItems[0].n)===norm(q)) sugItems=[];
  sugIdx=-1;
  box.hidden=!sugItems.length; $("#q").setAttribute("aria-expanded",String(!!sugItems.length));
  box.innerHTML=sugItems.map((x,i)=>`<li role="option"><button type="button" data-s="${i}"><span class="s-n">${hl(x.n,q)}${x.kind==="shop"?"<small>магазин</small>":x.kind==="merchant"?`<small>→ ${esc(x.cat)}</small>`:""}</span><span class="s-r">${x.p!=null?`${esc(x.bank)} <b>${fmtP(x.p)}</b>`:x.bank?esc(x.bank):"нет на картах"}</span></button></li>`).join("");
}
function pickSuggest(i){ const x=sugItems[i]; if(!x) return; query=x.n; clearTimeout(typeT); lastCounted=""; recordSearch(x.n); $("#q").value=x.n; selected=null; $("#suggest").hidden=true; $("#q").setAttribute("aria-expanded","false"); render(); metricsSearch("cards"); $("#q").blur(); }
$("#suggest").addEventListener("pointerdown",e=>e.preventDefault());   // не теряем фокус до выбора
$("#suggest").addEventListener("click",e=>{ const b=e.target.closest("[data-s]"); if(b) pickSuggest(+b.dataset.s); });
$("#q").addEventListener("focus",drawSuggest);
$("#q").addEventListener("blur",()=>setTimeout(()=>{ $("#suggest").hidden=true; $("#q").setAttribute("aria-expanded","false"); },120));
$("#q").addEventListener("keydown",e=>{
  if($("#suggest").hidden) return;
  const btns=[...$("#suggest").querySelectorAll("button")];
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){ e.preventDefault(); sugIdx=(sugIdx+(e.key==="ArrowDown"?1:-1)+btns.length)%btns.length; btns.forEach((b,i)=>b.classList.toggle("on",i===sugIdx)); btns[sugIdx]?.scrollIntoView({block:"nearest"}); }
  else if(e.key==="Enter"){ e.preventDefault(); pickSuggest(sugIdx>=0?sugIdx:0); }
  else if(e.key==="Escape"){ $("#suggest").hidden=true; }
});
$("#qClear").addEventListener("click",()=>{ query=""; $("#q").value=""; selected=null; render(); $("#q").focus(); drawSuggest(); });
$("#addBtn").addEventListener("click",()=>{ if(view==="shops") openShop("",true); else openEditor(null); });
new ResizeObserver(()=>layout()).observe($("#wallet"));
