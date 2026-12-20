// Только фиксированные события. Код Яндекса работает в отдельном фрейме без доступа к DOM и хранилищу кошелька.
const YM_ID=114174613, METRICS_KEY="cashbacker-analytics-consent-v1";
const METRICS_GOALS=new Set([
  "app_open","app_open_standalone","card_add","first_card","multiple_cards","card_edit","next_month",
  "scan_start","scan_ok","scan_fail","shop_scan_start","shop_scan_ok","shop_scan_fail",
  "search_cashback","search_result","search_no_result","search_product","product_result","product_no_result",
  "view_cards","view_shops","shop_add","shop_edit","install_click","install_complete","feedback_sent",
  "help","welcome_done","guide_done","guide_skip","tour_done"
]);
let metricsFrame=null, metricsPending=[], metricsShopTimer=0;
function metricsChoice(){
  try{return localStorage.getItem(METRICS_KEY);}catch{return null;}
}
function metricsPlatform(){
  if(window.KESHBEKER_NATIVE){
    const platform=window.Capacitor?.getPlatform?.();
    if(platform==="ios" || platform==="android") return platform;
    return location.protocol==="capacitor:"?"ios":"android";
  }
  return matchMedia("(display-mode: standalone)").matches || navigator.standalone===true?"pwa":"web";
}

// Выполняется только в sandbox. Инициализация получает очищенный адрес и платформу от родителя.
function metricsSandbox(){
  const script=document.createElement("script");
  script.src="https://mc.yandex.ru/metrika/tag.js";
  script.onerror=()=>parent.postMessage("metrics-error","*");
  window.ym=function(){(ym.a=ym.a||[]).push(arguments);};
  ym.l=Date.now();
  let counter;
  addEventListener("message",event=>{
    if(event.source!==parent) return;
    const data=event.data;
    if(!counter && data?.type==="metrics-init"){
      counter=data.id;
      ym(counter,"init",{url:data.url,referrer:"",defer:true,sendTitle:false,webvisor:false,
        clickmap:false,trackLinks:false,trackHash:false,ecommerce:false,disableYtm:true,
        disableFormAnalytics:true,accurateTrackBounce:true});
      ym(counter,"hit",data.url,{referer:"",params:{platform:data.platform}});
      document.head.appendChild(script);
    }else if(counter && data?.type==="metrics-goal" && (ym.a?.length||0)<100){
      ym(counter,"reachGoal",data.goal);
    }
  });
  parent.postMessage("metrics-ready","*");
}
function metricsStop(){
  clearTimeout(metricsShopTimer);
  metricsFrame?.remove();
  metricsFrame=null;
  metricsPending=[];
}
function metricsInit(){
  if(metricsFrame || metricsChoice()!=="yes" || !navigator.onLine) return;
  const frame=document.createElement("iframe");
  frame.hidden=true;
  frame.sandbox="allow-scripts";
  frame.referrerPolicy="no-referrer";
  frame.title="Яндекс Метрика";
  frame.srcdoc='<meta name="referrer" content="no-referrer"><script>('+metricsSandbox.toString()+')()</script>';
  metricsFrame=frame;
  document.body.appendChild(frame);
  track("app_open");
  if(metricsPlatform()==="pwa") track("app_open_standalone");
}
addEventListener("message",event=>{
  if(!metricsFrame || event.source!==metricsFrame.contentWindow) return;
  if(event.data==="metrics-error"){metricsStop();metricsRender();return;}
  if(event.data!=="metrics-ready" || !metricsPending || metricsChoice()!=="yes") return;
  const platform=metricsPlatform();
  // В Capacitor адрес WebView локальный. Для отчёта используем виртуальные страницы приложения.
  const url=window.KESHBEKER_NATIVE?"https://twinchik.github.io/keshbeker/app/"+platform+"/":location.origin+location.pathname;
  event.source.postMessage({type:"metrics-init",id:YM_ID,url,platform},"*");
  const pending=metricsPending;
  metricsPending=null;
  for(const goal of pending) track(goal);
});
function track(goal){
  if(!metricsFrame || !METRICS_GOALS.has(goal) || metricsChoice()!=="yes") return;
  if(metricsPending){
    if(metricsPending.length<100) metricsPending.push(goal);
    return;
  }
  metricsFrame.contentWindow?.postMessage({type:"metrics-goal",goal},"*");
}
function trackPage(name){
  if(name==="cards" || name==="shops") track(name==="cards"?"view_cards":"view_shops");
}
function metricsSearch(kind){
  if(!metricsFrame) return;
  if(kind==="cards" && document.querySelector("#q").value.trim()){
    track("search_cashback");
    track(document.querySelector("#answerBox .answer:not(.none)")?"search_result":"search_no_result");
  }else if(kind==="shops" && document.querySelector("#shopQ").value.trim()){
    track("search_product");
    track(document.querySelector("#shopList .pres, #shopList .shop")?"product_result":"product_no_result");
  }
}
function metricsRender(edit=false){
  const choice=metricsChoice(), button=document.querySelector("#metricsToggle"), panel=document.querySelector("#metricsPanel");
  document.querySelector("#metricsSettings").hidden=false;
  document.querySelector("#metricsPrivacy").href="https://yandex.ru/legal/confidential/";
  panel.hidden=!edit && (choice==="yes" || choice==="no");
  button.hidden=!panel.hidden;
  button.textContent=choice==="yes"?"Статистика: разрешена · Настроить":"Статистика: выключена · Настроить";
  document.querySelector("#metricsNotice").textContent=choice==="yes" && !metricsFrame?"Счётчик сейчас недоступен.":"";
}
function metricsSync(){
  if(metricsChoice()==="yes") metricsInit();
  else metricsStop();
  metricsRender();
}
function metricsSet(choice){
  if(choice==="no") metricsStop();
  try{localStorage.setItem(METRICS_KEY,choice);}catch{
    document.querySelector("#metricsNotice").textContent="Не удалось сохранить выбор. Статистика остановлена до перезагрузки.";
    return;
  }
  metricsSync();
}
document.querySelector("#shopQ").addEventListener("input",e=>{
  clearTimeout(metricsShopTimer);
  if(metricsFrame && e.target.value.trim().length>=2) metricsShopTimer=setTimeout(()=>metricsSearch("shops"),1500);
});
document.querySelector("#metricsAllow").onclick=()=>metricsSet("yes");
document.querySelector("#metricsDecline").onclick=()=>metricsSet("no");
document.addEventListener("click",e=>{
  const trigger=e.target.closest("[data-metrics-open], #metricsToggle");
  if(!trigger) return;
  trigger.closest(".scrim")?.remove();
  metricsRender(true);
  document.querySelector("#metricsSettings").scrollIntoView({block:"center"});
  document.querySelector("#metricsDecline").focus({preventScroll:true});
});
addEventListener("storage",e=>{if(e.key===METRICS_KEY || e.key===null) metricsSync();});
addEventListener("pageshow",e=>{if(e.persisted) metricsSync();});
addEventListener("online",metricsSync);
metricsSync();
