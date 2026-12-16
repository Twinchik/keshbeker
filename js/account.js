// Кешбекер — локальный профиль, хранение кошелька и обратная связь без аккаунта.
// Файлы из js/ подключаются в index.html по порядку и делят общие переменные.

/* ---------- local profile ---------- */
// Экран загрузки исчезает после чтения локального кошелька.
const splashStart=Date.now(); let splashGone=false;
function hideSplash(){
  if(splashGone) return; splashGone=true;
  const wait=Math.max(0,700-(Date.now()-splashStart));   // не мигать: показываем хотя бы 0,7 с
  setTimeout(()=>{ const el=document.getElementById("splash"); if(!el) return; el.classList.add("out"); setTimeout(()=>el.remove(),400); },wait);
}
setTimeout(hideSplash,8000);   // на всякий случай, если сеть совсем не отвечает
function drawAvatar(){ const b=$("#acctBtn"); b.hidden=false; fillAvatar(b); }
// своя аватарка хранится отдельной записью "_profile" рядом с картами
const PROFILE_ID="_profile";
const profileDoc=()=>allCards.find(c=>c.id===PROFILE_ID);
function fillAvatar(el){
  el.textContent="";
  const own=profileDoc()?.avatar;
  if(own){ const i=document.createElement("img"); i.alt=""; i.src=own; el.appendChild(i); }
  else {
  el.textContent = "К";
  }
  const del=el.id==="bigAv" && $("#avDel"); if(del) del.hidden=!own;
}
// Аватарка: после выбора фото открывается окно, где круг можно сдвинуть и приблизить.
// Возвращает готовую картинку 256×256 или null, если нажали «Отмена».
async function makeAvatar(file){
  const cv=await loadBitmap(file);                       // из photo.js: учитывает поворот, уменьшает до 1600 px
  return cropAvatar(cv);
}
function cropAvatar(cv){
  return new Promise(resolve=>{
    const s=document.createElement("div"); s.className="scrim"; s.id="avScrim"; s.style.zIndex=700;
    s.innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-label="Фото профиля">
      <h3>Фото профиля</h3>
      <div class="crop-stage" id="crStage"><canvas id="crImg"></canvas><span class="crop-ring" aria-hidden="true"></span></div>
      <label class="crop-zoom"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M8 11h6"/></svg>
        <input type="range" id="crZoom" min="1" max="4" step="0.01" value="1" aria-label="Приближение">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M8 11h6M11 8v6"/></svg></label>
      <div class="acts"><div></div><div><button type="button" class="btn ghost" id="crCancel">Отмена</button><button type="button" class="btn primary" id="crOk">Готово</button></div></div>
    </div>`;
    document.body.appendChild(s);
    const stage=$("#crStage"), img=$("#crImg"), zoomEl=$("#crZoom");
    img.width=cv.width; img.height=cv.height; img.getContext("2d").drawImage(cv,0,0);
    const W=cv.width, H=cv.height;
    let V=stage.clientWidth, base=V/Math.min(W,H), z=1, x=0, y=0;
    const sc=()=>base*z;
    const clamp=()=>{ const k=sc(); x=Math.min(0,Math.max(V-W*k,x)); y=Math.min(0,Math.max(V-H*k,y)); };
    const draw=()=>{ clamp(); img.style.transform=`translate(${x}px,${y}px) scale(${sc()})`; zoomEl.value=z; };
    // приблизить так, чтобы точка (fx,fy) внутри круга осталась на месте
    const zoomTo=(nz,fx=V/2,fy=V/2)=>{ nz=Math.min(4,Math.max(1,nz)); const k1=sc(); z=nz; const k2=sc(); x=fx-(fx-x)*k2/k1; y=fy-(fy-y)*k2/k1; draw(); };
    x=(V-W*base)/2; y=(V-H*base)/2; draw();                 // старт: по центру, как было раньше

    const pts=new Map(); let last=null;
    const rel=e=>{ const r=stage.getBoundingClientRect(); return [e.clientX-r.left, e.clientY-r.top]; };
    const gesture=()=>{ const v=[...pts.values()];
      if(v.length===1) return {cx:v[0][0], cy:v[0][1], d:0};
      return {cx:(v[0][0]+v[1][0])/2, cy:(v[0][1]+v[1][1])/2, d:Math.hypot(v[0][0]-v[1][0], v[0][1]-v[1][1])}; };
    stage.addEventListener("pointerdown",e=>{ stage.setPointerCapture(e.pointerId); pts.set(e.pointerId,rel(e)); last=gesture(); stage.classList.add("drag"); });
    stage.addEventListener("pointermove",e=>{ if(!pts.has(e.pointerId)) return; pts.set(e.pointerId,rel(e)); const g=gesture();
      if(last && g.d && last.d) zoomTo(z*g.d/last.d, g.cx, g.cy);
      if(last){ x+=g.cx-last.cx; y+=g.cy-last.cy; draw(); }
      last=g; });
    const up=e=>{ pts.delete(e.pointerId); last=pts.size?gesture():null; if(!pts.size) stage.classList.remove("drag"); };
    stage.addEventListener("pointerup",up); stage.addEventListener("pointercancel",up);
    stage.addEventListener("wheel",e=>{ e.preventDefault(); const [fx,fy]=rel(e); zoomTo(z*Math.exp(-e.deltaY/300),fx,fy); },{passive:false});
    zoomEl.addEventListener("input",()=>zoomTo(+zoomEl.value));
    const onResize=()=>{ const nv=stage.clientWidth; if(!nv||nv===V) return; const k=nv/V; x*=k; y*=k; V=nv; base=V/Math.min(W,H); draw(); };
    addEventListener("resize",onResize);

    const done=val=>{ removeEventListener("resize",onResize); s.remove(); resolve(val); };
    $("#crCancel").onclick=()=>done(null);
    s.addEventListener("click",e=>{ if(e.target===s) done(null); });
    $("#crOk").onclick=()=>{
      const k=sc(), S=256, out=document.createElement("canvas"); out.width=S; out.height=S;
      const g=out.getContext("2d"); g.imageSmoothingQuality="high";
      g.drawImage(cv, -x/k, -y/k, V/k, V/k, 0, 0, S, S);
      done(out.toDataURL("image/jpeg",.85));
    };
  });
}
async function setAvatar(url){
  const doc={...(profileDoc()||{id:PROFILE_ID}), id:PROFILE_ID, avatar:url, updatedAt:Date.now()};
  putCard(doc); drawAvatar(); const big=$("#bigAv"); if(big) fillAvatar(big);
  await store?.save(doc);
}
function wireAvatar(sheet){
  $("#avFile").onchange=async e=>{ const f=e.target.files&&e.target.files[0]; e.target.value=""; if(!f) return;
    let url; try{ url=await makeAvatar(f); }catch{ return toast("Не получилось открыть фото"); }
    if(url){ await setAvatar(url); toast("Аватарка обновлена"); } };
  $("#avDel").onclick=()=>setAvatar(null);
}
$("#acctBtn").addEventListener("click",()=>{
  const s=document.createElement("div"); s.className="scrim"; s.id="scrim";
  s.innerHTML=`<div class="sheet acct-sheet" role="dialog" aria-modal="true" aria-label="Аккаунт">
    <div class="acct"><label class="avatar big av-edit" id="bigAv" for="avFile" title="Сменить фото"></label><input class="vh" id="avFile" type="file" accept="image/*"><span class="av-acts"><label class="linkbtn" for="avFile">Сменить фото</label><button type="button" class="linkbtn" id="avDel" hidden>Убрать</button></span><strong id="acctName"></strong><span id="acctSub"></span></div>
    <p class="sync off">Карты хранятся только на этом устройстве${qhelp("Локальное хранение","Кошелёк не отправляется на сервер. При удалении данных приложения или смене устройства записи могут потеряться.")}</p>
    <div class="acct-theme">${themeSwitchHTML()}</div>${window.KESHBEKER_NATIVE?"":`<button type="button" class="linkbtn" data-metrics-open>Настройки статистики</button>`}
    <button type="button" class="acct-tips" id="replayHelp" aria-label="Показать подсказки для новичков" title="Подсказки для новичков"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 2V16h5v-.2c.1-.8.5-1.5 1.1-2A6 6 0 0 0 12 3z"/></svg></button>
    <button type="button" class="install-btn wide" data-install hidden><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5"/><path d="M5 20h14"/></svg>Установить приложение</button>
    <div class="acts"><div><button type="button" class="btn ghost" id="feedbackBtn">Обратная связь</button></div>
      <div><button type="button" class="btn ghost" id="acctClose">Закрыть</button></div></div>
  </div>`;
  document.body.appendChild(s);
  $("#acctName").classList.add("ym-hide-content");
  $("#acctName").textContent = "Профиль";
  $("#acctSub").textContent = "";
  $("#acctSub").hidden = true;
  fillAvatar($("#bigAv")); wireAvatar(s); refreshInstallUI();
  s.addEventListener("click",e=>{ if(e.target===s||e.target.id==="acctClose") s.remove();
    if(e.target.id==="feedbackBtn"){ s.remove(); openFeedback(); }
    if(e.target.closest?.("#replayHelp")){ s.remove(); replayOnboarding(); } });
  s.addEventListener("keydown",e=>{ if(e.key==="Escape") s.remove(); });
});
function openFeedback(){
  const s=document.createElement("div"); s.className="scrim"; s.id="scrim";
  s.innerHTML=`<form class="sheet ym-hide-content" id="feedbackForm" role="dialog" aria-modal="true" aria-label="Обратная связь">
    <h3>Обратная связь</h3>
    <div class="fl"><label for="feedbackCategory">Тема</label><select class="in" id="feedbackCategory" required><option value="bug">Ошибка / жалоба</option><option value="idea">Предложение</option><option value="partnership">Партнёрство</option><option value="other">Другое</option></select></div>
    <div class="fl"><label for="feedbackMessage">Сообщение</label><textarea class="in" id="feedbackMessage" rows="5" minlength="5" maxlength="2000" required placeholder="Написать своё обращение" style="resize:vertical"></textarea></div>
    <div class="fl"><label for="feedbackContact">Контакт для ответа (необязательно)</label><input class="in" id="feedbackContact" maxlength="120" placeholder="Email или Telegram" autocomplete="off"></div>
    <p id="feedbackStatus" class="auth-msg" role="status" aria-live="polite"></p>
    <div class="acts"><div><button type="button" class="btn ghost" id="feedbackBack">Назад</button></div><div><button type="submit" class="btn primary" id="feedbackSend">Отправить</button></div></div></form>`;
  document.body.appendChild(s);
  s.addEventListener("click",e=>{
    if(e.target===s){ s.remove(); return; }
    if(e.target.id==="feedbackBack"){ s.remove(); $("#acctBtn").click(); }
  });
  s.addEventListener("keydown",e=>{ if(e.key==="Escape") s.remove(); });
  const form=$("#feedbackForm"), send=$("#feedbackSend"), status=$("#feedbackStatus");
  form.addEventListener("submit",async e=>{
    e.preventDefault();
    if(send.disabled) return;
    const message=$("#feedbackMessage").value.trim(), category=$("#feedbackCategory").value, contact=$("#feedbackContact").value.trim();
    if(message.length<5 || message.length>2000 || contact.length>120 || !["bug","idea","partnership","other"].includes(category)){ status.textContent="Проверь тему и длину сообщения."; return; }
    send.disabled=true; status.className="auth-msg"; status.textContent="Отправляю…";
    try{
      const response=await fetch(CFG.url+"/functions/v1/feedback-public",{method:"POST",headers:{"Content-Type":"application/json",apikey:CFG.key,Authorization:"Bearer "+CFG.key},body:JSON.stringify({category,message,contact:contact||null}),signal:AbortSignal.timeout(20000)});
      if(response.status===429){ if(s.isConnected){status.className="auth-msg err";status.textContent="Слишком много обращений. Попробуй позже.";send.disabled=false;} return; }
      if(!response.ok || (await response.json()).ok!==true) throw new Error("Delivery failed");
      if(!s.isConnected) return;
      track("feedback_sent"); form.reset(); status.className="auth-msg ok"; status.textContent="Спасибо! Сообщение отправлено."; send.textContent="Отправлено";
    }catch{
      if(!s.isConnected) return;
      status.className="auth-msg err"; status.textContent="Не удалось отправить. Проверь интернет и попробуй снова."; send.disabled=false;
    }
  });
}

/* ---------- local storage ---------- */
const CFG=window.KESHBEKER_CONFIG||{};
const LOCAL_WALLET="cashbacker-local-cards-v1", LEGACY_WALLET="cashback-wallet-cache-v2", GUEST_WALLET="cashbacker-guest-cards";
const LEGACY_AUTH="sb-fzxhmkcrzuwothrtpflm-auth-token";
function readRecords(key){
  try{ const value=JSON.parse(localStorage.getItem(key)||"null"); return Array.isArray(value)?value:null; }catch{ return null; }
}
const readLS=()=>readRecords(LOCAL_WALLET);
function writeLS(records){
  try{ localStorage.setItem(LOCAL_WALLET,JSON.stringify(records)); return true; }
  catch{ $("#status").textContent="Не удалось сохранить данные на устройстве. Проверь свободное место."; return false; }
}
function migrateLocalWallet(){
  const existing=readLS(); if(existing!==null) return existing;
  let records=null, guest=null;
  try{
    guest=readRecords(GUEST_WALLET);
    const wasGuest=localStorage.getItem("cashbacker-guest")==="1";
    if(wasGuest) records=guest??readRecords(LEGACY_WALLET);
    else {
      const session=JSON.parse(localStorage.getItem(LEGACY_AUTH)||"null");
      const uid=session?.user?.id;
      if(typeof uid==="string" && /^[a-f0-9-]{36}$/i.test(uid)){
        const key=window.KESHBEKER_NATIVE ? LEGACY_WALLET+"-"+uid : LEGACY_WALLET;
        records=readRecords(key);
      }
    }
  }catch{}
  records=records??guest??[];
  // Keep old wallet copies intact; remove local auth credentials after successful local save.
  if(writeLS(records)){
    try{ localStorage.removeItem(LEGACY_AUTH); localStorage.removeItem(LEGACY_AUTH+"-code-verifier"); }catch{}
  }
  return records;
}
function startLocal(){
  const records=migrateLocalWallet();
  setAll(applyOrderOverride(records));
  store={save:async()=>writeLS(allCards),remove:async()=>writeLS(allCards)};
  applyRoll(); writeLS(allCards); drawAvatar(); render(); hideSplash();
  maybeWelcome(); if(!document.querySelector(".welcome")) maybeGuide();
}
startLocal();
