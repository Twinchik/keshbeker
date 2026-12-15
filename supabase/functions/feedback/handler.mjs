const cors={
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods":"POST, OPTIONS",
  "Cache-Control":"no-store"
};
const topics={bug:"Ошибка / жалоба",idea:"Предложение",partnership:"Партнёрство",other:"Другое"};
export async function handleFeedback(req,env,request=fetch){
  const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
  if(req.method==="OPTIONS") return new Response(null,{status:204,headers:cors});
  if(req.method!=="POST") return reply(405,{ok:false});
  const auth=req.headers.get("Authorization");
  if(!auth?.startsWith("Bearer ")) return reply(401,{ok:false});
  const {url,anonKey,serviceKey,botToken,chatId}=env;
  if(!url||!anonKey||!serviceKey||!/^\d+:[A-Za-z0-9_-]+$/.test(botToken||"")||!/^\d+$/.test(chatId||"")) return reply(503,{ok:false});
  try{
    const userResponse=await request(url+"/auth/v1/user",{headers:{apikey:anonKey,Authorization:auth},signal:AbortSignal.timeout(8000)});
    if(!userResponse.ok) return reply(401,{ok:false});
    const user=await userResponse.json();
    if(!/^[a-f0-9-]{36}$/i.test(user.id||"")||user.is_anonymous||!user.email_confirmed_at) return reply(403,{ok:false});
    if(Number(req.headers.get("content-length")||0)>16000) return reply(413,{ok:false});
    const raw=await req.text();
    if(raw.length>16000) return reply(413,{ok:false});
    let body;
    try{body=JSON.parse(raw);}catch{return reply(400,{ok:false});}
    if(!body||typeof body!=="object"||!Object.hasOwn(topics,body.category)||typeof body.message!=="string"||(body.contact!=null&&typeof body.contact!=="string")) return reply(400,{ok:false});
    const message=body.message.trim(),contact=(body.contact||"").trim();
    if(message.length<5||message.length>2000||contact.length>120) return reply(400,{ok:false});
    const claim=await request(url+"/rest/v1/rpc/claim_feedback_slot",{method:"POST",headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey,"Content-Type":"application/json"},body:JSON.stringify({p_uid:user.id}),signal:AbortSignal.timeout(8000)});
    if(!claim.ok) return reply(503,{ok:false});
    if(await claim.json()!==true) return reply(429,{ok:false});
    const text="Новое обращение · Кешбекер\nТема: "+topics[body.category]+"\n\n"+message+"\n\nКонтакт: "+(contact||"Не указан");
    const delivered=await request("https://api.telegram.org/bot"+botToken+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:chatId,text,link_preview_options:{is_disabled:true},protect_content:true}),signal:AbortSignal.timeout(10000)});
    if(!delivered.ok||(await delivered.json()).ok!==true) return reply(502,{ok:false});
    return reply(200,{ok:true});
  }catch{return reply(502,{ok:false});}
}
