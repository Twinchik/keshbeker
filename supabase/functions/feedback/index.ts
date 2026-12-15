import { handleFeedback } from "./handler.mjs";
Deno.serve((req: Request) => handleFeedback(req, {
  url: Deno.env.get("SUPABASE_URL"),
  anonKey: Deno.env.get("SUPABASE_ANON_KEY"),
  serviceKey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
  botToken: Deno.env.get("TELEGRAM_BOT_TOKEN"),
  chatId: Deno.env.get("TELEGRAM_CHAT_ID"),
}));
