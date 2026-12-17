/* eslint-disable @typescript-eslint/no-explicit-any */
import { z } from 'zod';

const isServer = typeof window === "undefined";

const envSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url("O URL do Supabase tem de ser um URL válido"),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1, "A chave Anon do Supabase é obrigatória"),
  SUPABASE_SERVICE_ROLE_KEY: isServer ? z.string().min(1, "A Service Role Key é obrigatória no servidor") : z.any().optional(),
  OPENROUTER_API_KEY: isServer ? z.string().min(1, "A chave da API do OpenRouter é obrigatória no servidor") : z.any().optional(),
  POLLINATIONS_API_KEY: z.string().optional(),
  // V3 (Stripe): opcionais. Sem elas a app funciona, mas o botão "Subscribe" mostra "Payments coming soon".
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_PRICE_ID_VIP: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  // URL público da app (para os links de regresso do Stripe). Ex.: http://localhost:3000 ou https://tickle-ai.vercel.app
  NEXT_PUBLIC_APP_URL: z.string().url("O NEXT_PUBLIC_APP_URL tem de ser um URL válido").optional(),
});

const processEnv = {
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || undefined,
  ...(isServer && {
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
    POLLINATIONS_API_KEY: process.env.POLLINATIONS_API_KEY,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || undefined,
    STRIPE_PRICE_ID_VIP: process.env.STRIPE_PRICE_ID_VIP || undefined,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || undefined,
  }),
};

const parsedEnv = envSchema.safeParse(processEnv);

if (!parsedEnv.success) {
  console.error("❌ Erro fatal nas Variáveis de Ambiente:", parsedEnv.error.format());
}

export const env = parsedEnv.success ? parsedEnv.data : (processEnv as any);
