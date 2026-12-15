import { describe,expect,it } from 'vitest';
import { handlePublicFeedback } from '../../supabase/functions/feedback-public/handler.mjs';
const env={url:'https://test.invalid',serviceKey:'synthetic-server',botToken:'123:synthetic',chatId:'123456'};
const input=(body={category:'idea',message:'Учебный текст'})=>new Request('https://test.invalid/feedback',{method:'POST',body:JSON.stringify(body)});
function scenario({slot=true,telegram=true}={}){
  const calls=[];
  const request=async(url,options)=>{calls.push({url,options});return Response.json(url.endsWith('/claim_public_feedback_slot')?slot:{ok:telegram});};
  return {calls,request};
}
describe('public feedback without account',()=>{
  it('uses the fixed chat and sends no identity or wallet',async()=>{
    const s=scenario();const r=await handlePublicFeedback(input({category:'idea',message:'Учебный текст',contact:'@example',chat_id:'999',wallet:'private'}),env,s.request);
    expect(r.status).toBe(200);expect(s.calls).toHaveLength(2);expect(s.calls[0].options.body).toBe('{}');
    const sent=JSON.parse(s.calls[1].options.body);expect(sent.chat_id).toBe(env.chatId);expect(sent.text).toContain('@example');expect(sent.text).not.toContain('private');
  });
  it('rejects invalid input and oversized body before using the quota',async()=>{
    const s=scenario();expect((await handlePublicFeedback(input({category:'invalid',message:'Учебный текст'}),env,s.request)).status).toBe(400);
    expect((await handlePublicFeedback(input({category:'idea',message:'a'.repeat(17000)}),env,s.request)).status).toBe(413);expect(s.calls).toHaveLength(0);
  });
  it('enforces quota and reports Telegram errors',async()=>{
    const s=scenario({slot:false});expect((await handlePublicFeedback(input(),env,s.request)).status).toBe(429);expect(s.calls).toHaveLength(1);
    const failed=scenario({telegram:false});expect((await handlePublicFeedback(input(),env,failed.request)).status).toBe(502);
  });
});
