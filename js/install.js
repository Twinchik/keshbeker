// Кешбекер — установка PWA из шапки и профиля.
// Если браузер поддерживает системный диалог, используем его; иначе показываем инструкцию.
// Уже установленные приложения и нативные оболочки не показывают кнопку.
let installPrompt = null, installedHere = false;
const ua = navigator.userAgent;
const isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isAndroid = /android/i.test(ua);
const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
// Встроенный браузер может не поддерживать установку.
const inAppBrowser = /telegram|instagram|fban|fbav|vkclient|line\//i.test(ua);

function canOfferInstall(){ return !window.KESHBEKER_NATIVE && !isStandalone() && !installedHere; }
function refreshInstallUI(){
  const show = canOfferInstall();
  document.querySelectorAll("[data-install]").forEach(el => { el.hidden = !show; });
}

addEventListener("beforeinstallprompt", e => { e.preventDefault(); installPrompt = e; refreshInstallUI(); });
addEventListener("appinstalled", () => { installedHere = true; installPrompt = null; track("install_complete"); refreshInstallUI(); if(typeof toast === "function") toast("Кешбекер установлен"); });
matchMedia("(display-mode: standalone)").addEventListener("change", refreshInstallUI);

const shareIcon = `<svg class="ins-ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/></svg>`;
const plusIcon = `<svg class="ins-ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>`;

function showInstallHelp(){
  if(!canOfferInstall() || document.querySelector("#installHelp")) return;
  const s = document.createElement("div"); s.className = "scrim"; s.id = "installHelp"; s.style.zIndex = 700;
  const steps = isIOS ? `<li>Открой Кешбекер в Safari и нажми ${shareIcon} <b>«Поделиться»</b> (значок со стрелкой; он может находиться в меню браузера).</li><li>Выбери ${plusIcon} <b>«На экран Домой»</b>.</li><li>Если есть переключатель «Открыть как веб-приложение», включи его. Нажми <b>«Добавить»</b>.</li>` : isAndroid ? `<li>Открой Кешбекер в Chrome или другом браузере с поддержкой установки.</li><li>Нажми меню <b>«⋮»</b> и выбери <b>«Установить приложение»</b> или «Добавить на главный экран».</li><li>Подтверди установку. Значок появится на главном экране.</li>` : `<li>Открой Кешбекер в Chrome или Edge.</li><li>Нажми значок установки в адресной строке либо найди в меню браузера пункт установки сайта как приложения.</li><li>На Mac в Safari также можно выбрать «Файл» → «Добавить в Dock», если этот пункт доступен.</li>`;
  s.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Установить приложение">
    <h3>Установить Кешбекер</h3>
    ${inAppBrowser ? `<p class="note warn" style="margin:0">Сначала открой сайт во внешнем браузере: ${isIOS ? "Safari" : "Chrome"}. В меню приложения выбери «Открыть в браузере».</p>` : ""}
    <ol class="ins-steps">${steps}</ol>
    <div class="acts"><div></div><div><button type="button" class="btn primary" data-close>Понятно</button></div></div>
  </div>`;
  document.body.appendChild(s);
  s.addEventListener("click", e => { if(e.target === s || e.target.closest("[data-close]")) s.remove(); });
  s.addEventListener("keydown", e => { if(e.key === "Escape") s.remove(); });
  s.querySelector("[data-close]").focus();
}

document.addEventListener("click", async e => {
  if(!e.target.closest("[data-install]") || !canOfferInstall()) return;
  track("install_click");
  if(installPrompt && !isIOS && !inAppBrowser){
    const p = installPrompt; installPrompt = null;
    try{ await p.prompt(); const choice = await p.userChoice; if(choice?.outcome === "accepted") installedHere = true; }
    catch{ showInstallHelp(); }
    refreshInstallUI();
  } else showInstallHelp();
});

refreshInstallUI();
