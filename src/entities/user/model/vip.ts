import { IUser } from "./types";

// Mensagens gratuitas por dia, partilhadas por todos os utilizadores grátis (renova às 00:00 UTC).
export const GLOBAL_DAILY_FREE_LIMIT = 50;
// Limite diário individual de um VIP quando a coluna vip_daily_limit não vem na query.
export const DEFAULT_VIP_DAILY_LIMIT = 150;
// Preço mensal da subscrição (com IVA incluído).
export const VIP_MONTHLY_PRICE_EUR = 6.99;
// Duração do VIP ativado manualmente no /admin.
export const VIP_MANUAL_DURATION_DAYS = 30;

type VipFields = Partial<Pick<IUser, "role" | "is_vip" | "vip_expires_at">>;
type DailyFields = Partial<Pick<IUser, "daily_message_count" | "last_message_date">>;

/** VIP pago/oferecido e ainda dentro da data de fim (vip_expires_at = null → sem fim). */
export function hasActiveVip(user?: VipFields | null, now: Date = new Date()): boolean {
  if (!user?.is_vip) return false;
  return !user.vip_expires_at || new Date(user.vip_expires_at) > now;
}

/** Acesso às funcionalidades VIP (modo atrevido): admin ou VIP ativo. */
export function hasVipAccess(user?: VipFields | null, now: Date = new Date()): boolean {
  return user?.role === "admin" || hasActiveVip(user, now);
}

/** Mensagens enviadas hoje (UTC). Se a última mensagem foi noutro dia, o contador ainda não foi reiniciado e vale 0. */
export function getTodayMessageCount(user?: DailyFields | null, todayUtc: string = new Date().toISOString().slice(0, 10)): number {
  if (!user || user.last_message_date !== todayUtc) return 0;
  return user.daily_message_count || 0;
}
