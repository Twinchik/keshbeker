const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store"};
const topics={bug:"Ошибка / жалоба",idea:"Предложение",partnership:"Партнёрство",other:"Другое"};
export async function handlePublicFeedback(req,env,request=fetch){
  const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  if(req.method!=="POST")return reply(405,{ok:false});
  const {url,serviceKey,botToken,chatId}=env;
  if(!url||!serviceKey||!/^\d+:[A-Za-z0-9_-]+$/.test(botToken||"")||!/^\d+$/.test(chatId||""))return reply(503,{ok:false});
  try{
    if(Number(req.headers.get("content-length")||0)>16000)return reply(413,{ok:false});
    if(!req.body)return reply(400,{ok:false});
    const reader=req.body.getReader(),decoder=new TextDecoder();
    let raw="",size=0;
    for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16000){await reader.cancel();return reply(413,{ok:false});}raw+=decoder.decode(value,{stream:true});}
    raw+=decoder.decode();
    let body;try{body=JSON.parse(raw);}catch{return reply(400,{ok:false});}
    if(!body||typeof body!=="object"||!Object.hasOwn(topics,body.category)||typeof body.message!=="string"||(body.contact!=null&&typeof body.contact!=="string"))return reply(400,{ok:false});
    const message=body.message.trim(),contact=(body.contact||"").trim();
    if(message.length<5||message.length>2000||contact.length>120)return reply(400,{ok:false});
    const claim=await request(url+"/rest/v1/rpc/claim_public_feedback_slot",{method:"POST",headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey,"Content-Type":"application/json"},body:"{}",signal:AbortSignal.timeout(8000)});
    if(!claim.ok)return reply(503,{ok:false});
    if(await claim.json()!==true)return reply(429,{ok:false});
    const text="Новое обращение · Кешбекер\nТема: "+topics[body.category]+"\n\n"+message+"\n\nКонтакт: "+(contact||"Не указан");
    const delivered=await request("https://api.telegram.org/bot"+botToken+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:chatId,text,link_preview_options:{is_disabled:true},protect_content:true}),signal:AbortSignal.timeout(10000)});
    if(!delivered.ok||(await delivered.json()).ok!==true)return reply(502,{ok:false});
    return reply(200,{ok:true});
  }catch{return reply(502,{ok:false});}
}
