// Статистика только после согласия, без содержимого кошелька и параметров событий.
const YM_ID=114174613, METRICS_KEY="cashbacker-analytics-consent-v1";
const METRICS_GOALS=new Set(["app_open","app_open_standalone","card_add","first_card","multiple_cards","card_edit","next_month","scan_start","scan_ok","scan_fail","shop_scan_start","shop_scan_ok","shop_scan_fail","search_cashback","search_result","search_no_result","search_product","product_result","product_no_result","view_cards","view_shops","shop_add","shop_edit","install_click","install_complete","feedback_sent","welcome_done","guide_done","guide_skip","tour_done"]);
let metricsEnabled=false;
function metricsChoice(){
  try{return localStorage.getItem(METRICS_KEY);}catch{return null;}
}
function metricsQueue(){(metricsQueue.a=metricsQueue.a||[]).push(arguments);}
function metricsInit(){
  if(metricsEnabled || window.KESHBEKER_NATIVE || metricsChoice()!=="yes") return;
  metricsEnabled=true;
  window.ym=metricsQueue; metricsQueue.l=Date.now();
  const script=document.createElement("script"); script.async=true; script.src="https://mc.yandex.ru/metrika/tag.js";
  script.addEventListener("error",()=>{metricsEnabled=false; metricsQueue.a=[];});
  document.head.appendChild(script);
  window.ym(YM_ID,"init",{webvisor:false,clickmap:false,trackLinks:false,trackHash:false,ecommerce:false,disableYtm:true,disableFormAnalytics:true,accurateTrackBounce:true,sendTitle:false,defer:true});
  window.ym(YM_ID,"hit",location.origin+location.pathname);
  track("app_open");
  if(matchMedia("(display-mode: standalone)").matches || navigator.standalone===true) track("app_open_standalone");
}
function track(goal, params){
  if(!metricsEnabled || metricsChoice()!=="yes" || !METRICS_GOALS.has(goal)) return;
  // Никогда не передаём params, названия, суммы, поисковые строки или идентификаторы.
  if(window.ym===metricsQueue && (metricsQueue.a?.length||0)>=100) return;
  try{window.ym(YM_ID,"reachGoal",goal);}catch{}
}
function trackPage(name){
  if(name==="cards" || name==="shops") track(name==="cards"?"view_cards":"view_shops");
}
function metricsSearch(kind){
  if(!metricsEnabled) return;
  if(kind==="cards"){
    if(!document.querySelector("#q")?.value.trim()) return;
    track("search_cashback");
    track(document.querySelector("#answerBox .answer:not(.none)")?"search_result":"search_no_result");
  }else if(kind==="shops"){
    if(!document.querySelector("#shopQ")?.value.trim()) return;
    track("search_product");
    track(document.querySelector("#shopList .pres, #shopList .shop")?"product_result":"product_no_result");
  }
}
function metricsRender(){
  const box=document.querySelector("#metricsSettings"), button=document.querySelector("#metricsToggle"), panel=document.querySelector("#metricsPanel");
  if(window.KESHBEKER_NATIVE) return;
  box.hidden=false; document.querySelector("#metricsPrivacy").href="https://yandex.ru/legal/confidential/";
  const choice=metricsChoice();
  panel.hidden=choice==="yes"||choice==="no";
  button.hidden=!panel.hidden;
  button.textContent=choice==="yes"?"Статистика: включена · Настроить":"Статистика: выключена · Настроить";
}
function metricsSet(choice){
  if(choice!=="yes" && choice!=="no") return;
  try{localStorage.setItem(METRICS_KEY,choice);}catch{document.querySelector("#metricsNotice").textContent="Не удалось сохранить выбор. Статистика не включена.";return;}
  if(choice==="no" && metricsEnabled){
    metricsEnabled=false;
    try{window.ym(YM_ID,"destruct");}catch{}
    location.reload();
    return;
  }
  metricsInit(); metricsRender();
}
let metricsShopTimer=0;
document.addEventListener("input",e=>{
  if(e.target.id!=="shopQ" || !metricsEnabled) return;
  clearTimeout(metricsShopTimer);
  if(e.target.value.trim().length>=2) metricsShopTimer=setTimeout(()=>metricsSearch("shops"),1500);
});
document.addEventListener("click",e=>{
  if(e.target.closest("#metricsAllow")) metricsSet("yes");
  else if(e.target.closest("#metricsDecline")) metricsSet("no");
  else if(e.target.closest("#metricsToggle")){document.querySelector("#metricsPanel").hidden=false;document.querySelector("#metricsToggle").hidden=true;}
  else if(e.target.closest("[data-metrics-open]")){
    e.target.closest(".scrim")?.remove();
    document.querySelector("#metricsSettings").scrollIntoView({block:"center"});
    document.querySelector("#metricsPanel").hidden=false;
    document.querySelector("#metricsToggle").hidden=true;
  }
});
addEventListener("storage",e=>{if(e.key===METRICS_KEY && e.newValue!=="yes" && metricsEnabled){metricsEnabled=false;try{window.ym(YM_ID,"destruct");}catch{}location.reload();}});
metricsRender(); metricsInit();
