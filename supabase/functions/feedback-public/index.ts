import { handlePublicFeedback } from "./handler.mjs";
Deno.serve((req: Request) => handlePublicFeedback(req,{
  url:Deno.env.get("SUPABASE_URL"),
  serviceKey:Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
  botToken:Deno.env.get("TELEGRAM_BOT_TOKEN"),
  chatId:Deno.env.get("TELEGRAM_CHAT_ID"),
}));
