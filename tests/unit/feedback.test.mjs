import { describe,expect,it } from 'vitest';
import { handleFeedback } from '../../supabase/functions/feedback/handler.mjs';
const env={url:'https://test.invalid',anonKey:'synthetic-anon',serviceKey:'synthetic-server',botToken:'123:synthetic',chatId:'123456'};
const uid='12345678-1234-1234-1234-123456789abc';
function scenario({auth=true,slot=true,telegram=true}={}){
  const calls=[];
  const request=async (url,options)=>{
    calls.push({url,options});
    if(url.endsWith('/auth/v1/user')) return Response.json({id:uid,email_confirmed_at:'2026-01-01'},{status:auth?200:401});
    if(url.endsWith('/claim_feedback_slot')) return Response.json(slot);
    return Response.json({ok:telegram});
  };
  return {calls,request};
}
function input(body={category:'idea',message:'Учебный текст',contact:'@example'},auth=true){
  return new Request('https://test.invalid/feedback',{method:'POST',headers:auth?{Authorization:'Bearer synthetic'}:{},body:JSON.stringify(body)});
}
describe('feedback Telegram delivery',()=>{
  it('sends only chosen topic, text and optional contact to fixed owner',async()=>{
    const s=scenario(); const response=await handleFeedback(input({...{category:'idea',message:'Учебный текст',contact:'@example'},chat_id:'999'}),env,s.request);
    expect(response.status).toBe(200);expect(await response.json()).toEqual({ok:true});
    expect(s.calls).toHaveLength(3);
    const sent=JSON.parse(s.calls[2].options.body);
    expect(sent.chat_id).toBe(env.chatId);expect(sent.text).toContain('@example');expect(sent.text).not.toContain(uid);
  });
  it('rejects guests and invalid categories without sending',async()=>{
    const s=scenario();expect((await handleFeedback(input(undefined,false),env,s.request)).status).toBe(401);
    expect((await handleFeedback(input({category:'invalid',message:'Учебный текст'}),env,s.request)).status).toBe(400);expect(s.calls).toHaveLength(1);
  });
  it('enforces server rate limit and does not report delivery on Telegram failure',async()=>{
    const limited=scenario({slot:false});expect((await handleFeedback(input(),env,limited.request)).status).toBe(429);expect(limited.calls).toHaveLength(2);
    const failed=scenario({telegram:false});expect((await handleFeedback(input(),env,failed.request)).status).toBe(502);
  });
});
