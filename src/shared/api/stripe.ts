import "server-only";
import Stripe from "stripe";
import { env } from "@/shared/config/env";

// Cliente Stripe do servidor (V3, Fase 3). Nunca importar no browser: usa a chave secreta.

let stripeClient: Stripe | null = null;

/** true quando as variáveis do Stripe estão no .env.local (ou na Vercel). */
export function isStripeConfigured(): boolean {
  return Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_PRICE_ID_VIP);
}

/** Devolve o cliente Stripe (criado só uma vez), ou null se a chave secreta não estiver configurada. */
export function getStripe(): Stripe | null {
  if (!env.STRIPE_SECRET_KEY) return null;
  if (!stripeClient) {
    stripeClient = new Stripe(env.STRIPE_SECRET_KEY);
  }
  return stripeClient;
}

/** URL público da app, para os links de regresso do checkout. */
export function getAppUrl(): string {
  return (env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}
