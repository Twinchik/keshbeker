// Кешбекер — Аккаунт, хранение и синхронизация с Supabase, вход и регистрация, импорт/экспорт, запуск.
// Файлы из js/ подключаются в index.html по порядку и делят общие переменные.

/* ---------- account ---------- */
let account={viewer:null,synced:false};
// экран загрузки убираем, когда понятно, что показывать: карты, гостевой режим или вход
const splashStart=Date.now(); let splashGone=false;
function hideSplash(){
  if(splashGone) return; splashGone=true;
  const wait=Math.max(0,700-(Date.now()-splashStart));   // не мигать: показываем хотя бы 0,7 с
  setTimeout(()=>{ const el=document.getElementById("splash"); if(!el) return; el.classList.add("out"); setTimeout(()=>el.remove(),400); },wait);
}
setTimeout(hideSplash,8000);   // на всякий случай, если сеть совсем не отвечает
function showGate(on){ if(on) hideSplash(); $("#gate").hidden=!on; $("#main").style.display=on?"none":"contents"; $("#addBtn").hidden=on; $("#acctBtn").hidden=on; $("#gateTheme").hidden=!on; }
$("#guestBtn").addEventListener("click",()=>{ track("guest"); startGuest(); });
function drawAvatar(){ const b=$("#acctBtn"); b.hidden=false; fillAvatar(b); }
// своя аватарка хранится отдельной записью "_profile" рядом с картами
const PROFILE_ID="_profile";
const profileDoc=()=>allCards.find(c=>c.id===PROFILE_ID);
function fillAvatar(el){
  el.textContent="";
  const own=profileDoc()?.avatar;
  if(own){ const i=document.createElement("img"); i.alt=""; i.src=own; el.appendChild(i); }
  else {
  el.textContent = account.synced ? (account.viewer?.email||"?")[0].toUpperCase() : "?";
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
  const v=account.viewer, s=document.createElement("div"); s.className="scrim"; s.id="scrim";
  s.innerHTML=`<div class="sheet acct-sheet" role="dialog" aria-modal="true" aria-label="Аккаунт">
    <div class="acct"><label class="avatar big av-edit" id="bigAv" for="avFile" title="Сменить фото"></label><input class="vh" id="avFile" type="file" accept="image/*"><span class="av-acts"><label class="linkbtn" for="avFile">Сменить фото</label><button type="button" class="linkbtn" id="avDel" hidden>Убрать</button></span><strong id="acctName"></strong><span id="acctSub"></span></div>
    <p class="sync${account.synced?"":" off"}">${account.synced?`Синхронизировано · ${cards.length} ${plural(cards.length,["карта","карты","карт"])}`:"Карты хранятся только в этом браузере"}${account.synced
      ? qhelp("Синхронизация","Твои карты видны только тебе, на любом устройстве, где ты вошёл. Если выйти, карты пропадут с этого устройства, но останутся в аккаунте — после входа они вернутся.")
      : qhelp("Без входа","Войди или зарегистрируйся, чтобы карты не потерялись и были на всех устройствах. Карты, добавленные без входа, в аккаунт не переносятся — они остаются в режиме без входа на этом устройстве.")}</p>
    <div class="acct-theme">${themeSwitchHTML()}</div>
    <button type="button" class="acct-tips" id="replayHelp" aria-label="Показать подсказки для новичков" title="Подсказки для новичков"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 2V16h5v-.2c.1-.8.5-1.5 1.1-2A6 6 0 0 0 12 3z"/></svg></button>
    <button type="button" class="install-btn wide" data-install hidden><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5"/><path d="M5 20h14"/></svg>Установить приложение</button>
    <button type="button" class="btn" id="feedbackBtn">Обратная связь</button>
    <div class="acts"><div>${account.synced?`<button type="button" class="btn danger" id="signOut">Выйти</button>`:`<button type="button" class="btn primary" id="toLogin">Войти</button>`}</div><div><button type="button" class="btn ghost" id="acctClose">Закрыть</button></div></div>
  </div>`;
  document.body.appendChild(s);
  $("#acctName").classList.add("ym-hide-content");
  $("#acctName").textContent = account.synced ? (v?.email||"Твой аккаунт") : "Гость";
  $("#acctSub").textContent = account.synced ? "" : "Ты не вошёл в аккаунт";
  $("#acctSub").hidden = account.synced;
  fillAvatar($("#bigAv")); wireAvatar(s); refreshInstallUI();
  s.addEventListener("click",e=>{ if(e.target===s||e.target.id==="acctClose") s.remove();
    if(e.target.id==="signOut"){ s.remove(); signOut(); }
    if(e.target.id==="toLogin"){ s.remove(); loginFromGuest(); }
    if(e.target.id==="feedbackBtn"){ s.remove(); openFeedback(); }
    if(e.target.closest?.("#replayHelp")){ s.remove(); replayOnboarding(); } });
  s.addEventListener("keydown",e=>{ if(e.key==="Escape") s.remove(); });
});
function openFeedback(){
  const s=document.createElement("div"); s.className="scrim"; s.id="scrim";
  const canSend=!!(account.synced && session?.user?.id && sb);
  s.innerHTML=`<form class="sheet ym-hide-content" id="feedbackForm" role="dialog" aria-modal="true" aria-label="Обратная связь">
    <h3>Обратная связь</h3>
    ${canSend?`<p class="note">Расскажи, что можно улучшить. Сообщение отправится разработчику в Telegram.</p>
    <div class="fl"><label for="feedbackCategory">Тема</label><select class="in" id="feedbackCategory" required><option value="bug">Ошибка / жалоба</option><option value="idea">Предложение</option><option value="partnership">Партнёрство</option><option value="other">Другое</option></select></div>
    <div class="fl"><label for="feedbackMessage">Сообщение</label><textarea class="in" id="feedbackMessage" rows="5" minlength="5" maxlength="2000" required placeholder="Напиши подробнее…" style="resize:vertical"></textarea></div>
    <div class="fl"><label for="feedbackContact">Контакт для ответа (необязательно)</label><input class="in" id="feedbackContact" maxlength="120" placeholder="Email или Telegram" autocomplete="off"></div>
    <p class="note">Нажимая «Отправить», ты передаёшь текст и указанный контакт разработчику через Telegram. Не указывай пароли и платёжные данные.</p>
    <p id="feedbackStatus" class="auth-msg" role="status" aria-live="polite"></p>`:`<p class="note">Чтобы отправить обращение, войди или зарегистрируйся. Это защищает обратную связь от спама.</p>`}
    <div class="acts"><div><button type="button" class="btn ghost" id="feedbackBack">Назад</button></div><div>${canSend?`<button type="submit" class="btn primary" id="feedbackSend">Отправить</button>`:`<button type="button" class="btn primary" id="feedbackLogin">Войти</button>`}</div></div></form>`;
  document.body.appendChild(s);
  s.addEventListener("click",e=>{
    if(e.target===s){ s.remove(); return; }
    if(e.target.id==="feedbackBack"){ s.remove(); $("#acctBtn").click(); }
    if(e.target.id==="feedbackLogin"){ s.remove(); loginFromGuest(); }
  });
  s.addEventListener("keydown",e=>{ if(e.key==="Escape") s.remove(); });
  if(!canSend) return;
  const form=$("#feedbackForm"), send=$("#feedbackSend"), status=$("#feedbackStatus");
  const uid=session.user.id;
  form.addEventListener("submit",async e=>{
    e.preventDefault();
    if(send.disabled) return;
    const message=$("#feedbackMessage").value.trim(), category=$("#feedbackCategory").value, contact=$("#feedbackContact").value.trim();
    if(message.length<5 || message.length>2000 || contact.length>120 || !["bug","idea","partnership","other"].includes(category)){ status.textContent="Проверь тему и длину сообщения."; return; }
    if(!account.synced || session?.user?.id!==uid){ status.textContent="Войди снова, чтобы отправить сообщение."; return; }
    send.disabled=true; status.className="auth-msg"; status.textContent="Отправляю…";
    try{
      const {data,error}=await sb.functions.invoke("feedback",{body:{category,message,contact:contact||null}});
      if(error || data?.ok!==true) throw error||new Error("Delivery failed");
      if(!s.isConnected) return;
      form.reset(); status.className="auth-msg ok"; status.textContent="Спасибо! Сообщение отправлено.";
      send.textContent="Отправлено";
    }catch(error){
      if(!s.isConnected) return;
      status.className="auth-msg err"; status.textContent=error?.context?.status===429?"Можно отправить одно обращение в минуту. Попробуй чуть позже.":"Не удалось отправить. Проверь интернет и попробуй снова.";
      send.disabled=false;
    }
  });
}
const plural=(n,f)=>f[(n%10===1&&n%100!==11)?0:(n%10>=2&&n%10<=4&&(n%100<10||n%100>=20))?1:2];

/* ---------- storage ---------- */
const SO="cashbacker-signedout", GUEST="cashbacker-guest";
const lsGet=k=>{ try{ return localStorage.getItem(k); }catch{ return null; } };
const lsSet=(k,v)=>{ try{ localStorage.setItem(k,v); }catch{} };
const lsDel=k=>{ try{ localStorage.removeItem(k); }catch{} };
// карты аккаунта (копия с сервера) и карты гостя хранятся раздельно: при входе гостевые карты
// в аккаунт не попадают и остаются на этом устройстве для режима «без входа»
const LS="cashback-wallet-cache-v2", GLS="cashbacker-guest-cards";
const isGuest=()=>lsGet(GUEST)==="1";
const nativeShell=window.KESHBEKER_NATIVE;
let nativeCacheOwner=null;
const lsKey=()=>isGuest()?GLS:nativeShell ? (nativeCacheOwner ? LS+"-"+nativeCacheOwner : null) : LS;
// раньше гостевые карты лежали вместе с кешем аккаунта — переносим их в своё место
if(isGuest() && lsGet(GLS)===null && lsGet(LS)!==null){ lsSet(GLS, lsGet(LS)); lsDel(LS); }
const readLS=()=>{ try{ return JSON.parse((lsKey() && localStorage.getItem(lsKey()))||"null"); }catch{ return null; } };
const writeLS=v=>{ try{ if(lsKey()) localStorage.setItem(lsKey(),JSON.stringify(v)); }catch{} };
const setStatus=t=>$("#status").textContent=t;

const cached=readLS(); if(Array.isArray(cached)){ setAll(cached); }
render();

let unsub=null, sb=null, session=null;
const CFG=window.KESHBEKER_CONFIG||{};

// таблица cards: одна строка = одна карта пользователя (id, user_id, data)
function makeCol(){
  const uid=session.user.id;
  return {
    doc:id=>({
      set:async c=>{ const {error}=await sb.from("cards").upsert({id, user_id:uid, data:c, updated_at:new Date().toISOString()}); if(error) throw error; },
      delete:async()=>{ const {error}=await sb.from("cards").delete().eq("user_id",uid).eq("id",id); if(error) throw error; }
    }),
    onSnapshot:(cb,err)=>{
      let alive=true;
      const pull=async()=>{ if(!alive) return; const {data,error}=await sb.from("cards").select("id,data").eq("user_id",uid);
        if(error){ err&&err(error); return; } if(alive) cb({docs:data.map(r=>({id:r.id,data:()=>r.data}))}); };
      pull();
      // обновляемся, когда приложение снова открыли, и раз в минуту
      const onVis=()=>{ if(document.visibilityState==="visible") pull(); };
      document.addEventListener("visibilitychange",onVis); const t=setInterval(pull,60000);
      return ()=>{ alive=false; document.removeEventListener("visibilitychange",onVis); clearInterval(t); };
    }
  };
}
function startSynced(){
  lsDel(GUEST); trackUser(session.user.id);
  account={viewer:{email:session.user.email}, synced:true}; drawAvatar(); showGate(false); setStatus("");
  if(nativeShell) hideSplash(); // кеш доступен сразу, даже если запрос ждёт сеть
  const col=makeCol();
  store={
    save:async c=>{ writeLS(allCards); try{ await col.doc(c.id).set(c); setStatus(""); }catch(e){ setStatus("Не сохранилось: "+(e?.message||"нет связи")+". Попробуй ещё раз."); } },
    remove:async id=>{ writeLS(allCards); try{ await col.doc(id).delete(); }catch(e){ setStatus("Не удалилось: "+(e?.message||"нет связи")); } }
  };
  render();
  let firstSnap=true;
  unsub=col.onSnapshot(snap=>{
    setAll(applyOrderOverride(snap.docs.map(d=>({...d.data(),id:d.id}))));
    applyRoll(); writeLS(allCards); drawAvatar(); hideSplash();
    if(firstSnap){ firstSnap=false; maybeGuide(); }   // карт нет — откроется «Новая карта» с подсказками
    if(editing) return; render();
  }, e=>{ if(nativeShell) hideSplash(); setStatus("Нет связи с базой: "+(e.message||e)+". Проверь интернет или VPN."); });
}
function loginFromGuest(){
  $("#authForm").hidden=false; $("#resetForm").hidden=true; setAuthMode("in");
  showGate(true); setTimeout(()=>$("#authEmail").focus(),50);
}
function startGuest(){
  hideSplash(); trackUser(deviceId());
  if(!isGuest()){ lsSet(GUEST,"1"); setAll(readLS()||[]); }   // вернулись в режим без входа — достаём его карты
  account={viewer:null, synced:false}; drawAvatar(); showGate(false);
  store={ save:async()=>writeLS(allCards), remove:async()=>writeLS(allCards) };
  applyRoll(); writeLS(allCards); render();
  setStatus("Без входа карты хранятся только в этом браузере");
  maybeGuide();
}
async function signOut(){
  unsub?.(); unsub=null; store=null;
  if(nativeShell && nativeCacheOwner) lsDel(LS+"-"+nativeCacheOwner);
  nativeCacheOwner=null;
  lsDel(GUEST); lsDel(LS);
  setAll([]); selected=null; query=""; $("#q").value="";
  account={viewer:null, synced:false};
  render(); setAuthMode("in"); $("#authPass").value=""; $("#authPass2").value=""; $("#authSubmit").disabled=false; showGate(true); setStatus("");
  try{ await sb?.auth.signOut(); }catch{}
  session=null;
  toast("Ты вышел из Кешбекера");
}

/* ---------- вход и регистрация ---------- */
let authMode="in";
function setAuthMode(m){
  authMode=m;
  $("#authTabs").querySelectorAll("button").forEach(b=>b.setAttribute("aria-selected",b.dataset.mode===m));
  $("#authPass2").hidden = m!=="up"; $("#authPass2").required = m==="up";
  $("#authPass").autocomplete = m==="up" ? "new-password" : "current-password";
  $("#authSubmit").textContent = m==="up" ? "Зарегистрироваться" : "Войти";
  $("#forgotBtn").hidden = m==="up"; authMsg("");
}
function authMsg(t,kind){ const el=$("#authMsg"); el.textContent=t; el.className="auth-msg"+(kind?" "+kind:""); }
const ERR={
  "Invalid login credentials":"Неверная почта или пароль. Нет аккаунта? Открой вкладку «Регистрация».",
  "Email not confirmed":"Почта ещё не подтверждена. Открой письмо от Кешбекера и нажми на ссылку.",
  "User already registered":"Такая почта уже зарегистрирована. Войди или восстанови пароль."
};
function ruErr(e){
  const m=e?.message||"";
  if(ERR[m]) return ERR[m];
  // Supabase отдаёт код ошибки: по нему точнее, чем по тексту
  const code=e?.code||"";
  if(code==="same_password" || /different from the old/i.test(m)) return "Это твой текущий пароль. Придумай новый, другой.";
  if(code==="weak_password" || /at least \d+ characters|password should/i.test(m)){
    const n=(m.match(/at least (\d+)/)||[])[1]||6;
    return `Пароль слишком короткий: нужно минимум ${n} символов.`;
  }
  if(code==="reauthentication_needed" || /reauthenticat/i.test(m)) return "Ссылка для смены пароля устарела. Нажми «Забыл пароль» ещё раз.";
  if(/password/i.test(m)) return "Не получилось сменить пароль: "+m;
  // письмо не ушло: Supabase не смог отправить его через почтовый сервер
  if(/error sending .*confirmation/i.test(m)) return "Не получилось отправить письмо для подтверждения почты. Попробуй ещё раз чуть позже.";
  if(/error sending .*(recovery|reset)/i.test(m)) return "Не получилось отправить письмо для смены пароля. Попробуй ещё раз чуть позже.";
  if(/error sending .*email/i.test(m)) return "Не получилось отправить письмо. Попробуй ещё раз чуть позже.";
  if(/rate limit/i.test(m)) return "Слишком много попыток. Подожди пару минут.";
  if(/fetch|network/i.test(m) || !m) return "Нет связи с сервером. Проверь интернет или включи VPN.";
  return "Не получилось: "+m;
}
$("#authTabs").addEventListener("click",e=>{ const b=e.target.closest("[data-mode]"); if(b) setAuthMode(b.dataset.mode); });
$("#authForm").addEventListener("submit",async e=>{
  e.preventDefault();
  if(!sb) return authMsg("Сайт ещё не подключён к базе. Заполни config.js.","err");
  const email=$("#authEmail").value.trim(), pass=$("#authPass").value;
  if(authMode==="up" && pass!==$("#authPass2").value) return authMsg("Пароли не совпадают.","err");
  const btn=$("#authSubmit"); btn.disabled=true; authMsg(authMode==="up"?"Регистрирую…":"Вхожу…");
  try{
    if(authMode==="up"){
      const {data,error}=await sb.auth.signUp({email,password:pass,options:{emailRedirectTo:nativeShell?.redirect || location.origin+location.pathname}});
      if(error) throw error;
      track("signup");
      if(!data.session) authMsg("Готово! Мы отправили письмо на "+email+". Открой его и нажми на ссылку, чтобы подтвердить почту.","ok");
    } else {
      const {error}=await sb.auth.signInWithPassword({email,password:pass});
      if(error) throw error;
      track("login");
      authMsg("");
    }
  }catch(err){ authMsg(ruErr(err),"err"); }
  btn.disabled=false;
});
$("#forgotBtn").addEventListener("click",async()=>{
  const email=$("#authEmail").value.trim();
  if(!email) return authMsg("Впиши почту, и я пришлю ссылку для смены пароля.","err");
  if(!sb) return;
  const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:nativeShell?.recoveryRedirect || location.origin+location.pathname});
  authMsg(error?ruErr(error):"Если эта почта зарегистрирована, письмо со ссылкой придёт в течение пары минут. Проверь папку «Спам». Не пришло — значит, такой почты нет: зарегистрируйся.", error?"err":"ok");
});
$("#resetForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const {error}=await sb.auth.updateUser({password:$("#newPass").value});
  const m=$("#resetMsg"); m.textContent=error?ruErr(error):"Пароль изменён"; m.className="auth-msg "+(error?"err":"ok");
  if(!error){ $("#resetForm").hidden=true; $("#authForm").hidden=false; $("#guestBtn").hidden=false; if(session) startSynced(); }
});

setAuthMode("in");
const cfgBad = !CFG.url || !CFG.key || /ВСТАВЬ/.test(CFG.url+CFG.key) || /\/rest\/v1/.test(CFG.url);
if(!window.supabase || cfgBad){
  if(lsGet(GUEST)==="1") startGuest(); else { showGate(true); maybeWelcome(); }
  authMsg(!window.supabase ? "Не загрузилась библиотека входа. Проверь интернет или включи VPN и обнови страницу."
    : !window.KESHBEKER_CONFIG ? "Не загрузился config.js или в нём ошибка. Проверь, что файл загружен на сайт и кавычки в нём прямые \"…\", а не «…» или “…”."
    : /ВСТАВЬ/.test(CFG.url+CFG.key) ? "В config.js остался текст ВСТАВЬ_СЮДА — впиши туда адрес проекта и ключ anon public."
    : /\/rest\/v1/.test(CFG.url) ? "В config.js адрес проекта нужно указать без /rest/v1/ на конце."
    : "Сайт ещё не подключён к базе. Заполни config.js.","err");
} else {
  sb=window.supabase.createClient(CFG.url, CFG.key, {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:!nativeShell,...(nativeShell ? { flowType:"pkce" } : {})}});
  let started=false, recovering=false;
  const showRecovery=()=>{ showGate(true); $("#authForm").hidden=true; $("#resetForm").hidden=false; $("#guestBtn").hidden=true; };
  const showSignedOut=()=>{ if(lsGet(GUEST)==="1") startGuest(); else { showGate(true); maybeWelcome(); } };
  sb.auth.onAuthStateChange((event, sess)=>{
    session=sess;
    if(event==="PASSWORD_RECOVERY"){ showRecovery(); return; }
    if(sess && !started && !recovering && $("#resetForm").hidden){ started=true; setTimeout(()=>{
      if(!session || recovering) return;
      if(nativeShell) nativeCacheOwner=session.user.id;
      setAll(isGuest() ? [] : (readLS()||[]));   // гостевые карты в аккаунт не переносим
      startSynced(); },0); }
    if(!sess) started=false;
  });
  sb.auth.getSession().then(({data})=>{
    if(!data.session && !recovering && $("#resetForm").hidden) showSignedOut();
  }).catch(()=>{ if(nativeShell && !session) showSignedOut(); });
  let currentCode="";
  nativeShell?.onAuthLink(async ({code,recovery})=>{
    if(currentCode===code) return;
    currentCode=code;
    recovering=recovery;
    try{
      const {data,error}=await sb.auth.exchangeCodeForSession(code);
      if(error || !data.session) throw error || new Error("Сессия не создана");
      if(recovery){
        unsub?.(); unsub=null; store=null;
        nativeCacheOwner=data.session.user.id;
        lsDel(GUEST);
        setAll(readLS()||[]);
        showRecovery();
      }
    }catch{
      currentCode="";
      if(!session) showSignedOut();
      toast("Ссылка устарела. Запроси новое письмо.");
    }finally{ recovering=false; }
  }).catch(()=>{});

}

/* ---------- глазик в полях пароля: показать / скрыть, что вводишь ---------- */
(() => {
  const EYE = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`;
  const EYE_OFF = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7c1.9 0 3.5-.6 4.9-1.4"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>`;
  document.querySelectorAll('input[type="password"]').forEach(inp => {
    const w = document.createElement("div"); w.className = "pw";
    inp.before(w); w.appendChild(inp);
    const b = document.createElement("button"); b.type = "button"; b.className = "pw-eye";
    const set = show => { inp.type = show ? "text" : "password"; b.innerHTML = show ? EYE_OFF : EYE;
      b.setAttribute("aria-label", show ? "Скрыть пароль" : "Показать пароль"); b.setAttribute("aria-pressed", show); };
    set(false); w.appendChild(b);
    b.addEventListener("pointerdown", e => e.preventDefault());   // не уводить фокус: клавиатура остаётся открытой
    b.addEventListener("click", () => { set(inp.type === "password"); track("pass_show"); });
    // перед отправкой прячем обратно — так браузер нормально предложит сохранить пароль
    inp.form?.addEventListener("submit", () => set(false), true);
  });
})();
