import { IUser } from "@/entities/user/model/types";
import { VIP_MONTHLY_PRICE_EUR, getTodayMessageCount, hasActiveVip } from "@/entities/user/model/vip";

export interface AdminStats {
  /** Mensagens enviadas desde sempre por todos os utilizadores (message_count). */
  totalAllTimeMessages: number;
  /** Mensagens de hoje (UTC) dos utilizadores grátis: é isto que gasta o limite gratuito diário. */
  freeMessagesToday: number;
  /** Mensagens de hoje (UTC) de VIPs e admin: não gastam o limite gratuito. */
  vipMessagesToday: number;
  /** Utilizadores normais (role = 'user') com VIP ativo. O admin não conta como subscritor. */
  activeVipCount: number;
  /** Receita mensal bruta estimada (IVA incluído). */
  monthlyRevenueEur: number;
}

/** Um utilizador gasta o limite gratuito se não for admin nem tiver VIP ativo (igual à regra do servidor). */
export function isFreeUser(user: IUser, now: Date = new Date()): boolean {
  return user.role !== "admin" && !hasActiveVip(user, now);
}

export function computeAdminStats(users: IUser[], todayUtc: string, now: Date = new Date()): AdminStats {
  let totalAllTimeMessages = 0;
  let freeMessagesToday = 0;
  let vipMessagesToday = 0;
  let activeVipCount = 0;

  for (const u of users) {
    totalAllTimeMessages += u.message_count || 0;

    const today = getTodayMessageCount(u, todayUtc);
    if (isFreeUser(u, now)) {
      freeMessagesToday += today;
    } else {
      vipMessagesToday += today;
    }

    if (u.role === "user" && hasActiveVip(u, now)) {
      activeVipCount += 1;
    }
  }

  return {
    totalAllTimeMessages,
    freeMessagesToday,
    vipMessagesToday,
    activeVipCount,
    monthlyRevenueEur: activeVipCount * VIP_MONTHLY_PRICE_EUR,
  };
}

/** Data em formato dd/mm/aaaa, sempre em UTC (igual no servidor e no browser). */
export function formatDateUtc(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-PT", { timeZone: "UTC" });
}

export function formatEur(value: number): string {
  return value.toLocaleString("pt-PT", { style: "currency", currency: "EUR" });
}
