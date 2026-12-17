"use client";

import { CalendarClock, Crown, ImageIcon, Loader2, MessageSquare, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PollinationsStatus } from "@/shared/api/supabaseAdmin";
import { VIP_MONTHLY_PRICE_EUR } from "@/entities/user/model/vip";
import { formatEur } from "../lib/adminStats";
import { ProgressBar, StatCard, toPercent } from "./StatCard";

// Ordem no ecrã: 1) Total geral  2) Limite gratuito  3) Imagens Pollinations  4) Subscritores VIP

export function TotalMessagesCard({ total }: { total: number }) {
  return (
    <StatCard
      label="Total Geral Enviado pelos Utilizadores"
      value={total}
      unit="mensagens + imagens"
      icon={MessageSquare}
      valueClassName="text-primary"
    >
      <p className="text-xs text-muted-foreground">
        Soma acumulada de todas as mensagens de texto e imagens enviadas pelos utilizadores registados.
      </p>
    </StatCard>
  );
}

interface FreeDailyLimitCardProps {
  freeMessagesToday: number;
  vipMessagesToday: number;
  dailyLimit: number;
}

export function FreeDailyLimitCard({ freeMessagesToday, vipMessagesToday, dailyLimit }: FreeDailyLimitCardProps) {
  const isBlocked = freeMessagesToday >= dailyLimit;

  return (
    <StatCard
      label="Limite Gratuito de Hoje (UTC)"
      value={freeMessagesToday}
      unit={`/ ${dailyLimit} mensagens`}
      icon={CalendarClock}
    >
      <div className="space-y-2">
        <ProgressBar
          percent={toPercent(freeMessagesToday, dailyLimit)}
          barClassName={isBlocked ? "bg-destructive" : "bg-primary"}
        />
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className={isBlocked ? "text-destructive font-semibold" : "text-primary font-semibold"}>
            {isBlocked
              ? `🔒 Chat grátis bloqueado hoje (${dailyLimit}/${dailyLimit})`
              : "🟢 Chat aberto para envio de mensagens"}
          </span>
          <span className="text-muted-foreground shrink-0">Renova às 00:00 UTC</span>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Conta só utilizadores grátis. Hoje VIP/admin enviaram mais {vipMessagesToday} (não contam).
        </p>
      </div>
    </StatCard>
  );
}

interface PollinationsCardProps {
  status: PollinationsStatus;
  hasKey: boolean;
  isResetting: boolean;
  onReset: () => void;
}

export function PollinationsCard({ status, hasKey, isResetting, onReset }: PollinationsCardProps) {
  const isOnFree = !hasKey || status.using_free_fallback || status.images_generated >= status.image_limit;

  return (
    <StatCard
      label="API Pollinations de Hoje (UTC)"
      value={status.images_generated}
      unit={`/ ${status.image_limit} imgs`}
      icon={ImageIcon}
    >
      <div className="space-y-2">
        <ProgressBar
          percent={toPercent(status.images_generated, status.image_limit)}
          barClassName={isOnFree ? "bg-amber-500" : "bg-primary"}
        />
        <div className="flex flex-col gap-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className={isOnFree ? "text-amber-500 font-semibold" : "text-primary font-semibold"}>
              {!hasKey
                ? "⚠️ Sem chave API — Em uso: API Free"
                : isOnFree
                  ? "⚠️ Limite atingido — Em uso: API Model Free"
                  : "🟢 API Pollinations ativa (Chave FLUX)"}
            </span>
            <span className="text-muted-foreground shrink-0">Renova às 00:00 UTC</span>
          </div>

          {isOnFree && hasKey && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-muted-foreground truncate">
                Passou em silêncio (sem aviso aos users)
              </span>
              <Button size="sm" className="h-6 px-2 text-[11px]" disabled={isResetting} onClick={onReset}>
                {isResetting ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <>
                    <RotateCcw className="mr-1 h-3 w-3" />
                    Reativar
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
      </div>
    </StatCard>
  );
}

interface VipSubscribersCardProps {
  activeVipCount: number;
  monthlyRevenueEur: number;
}

export function VipSubscribersCard({ activeVipCount, monthlyRevenueEur }: VipSubscribersCardProps) {
  return (
    <StatCard
      label="Subscritores VIP Ativos"
      value={activeVipCount}
      unit={activeVipCount === 1 ? "subscritor" : "subscritores"}
      icon={Crown}
      valueClassName="text-primary"
    >
      <div className="space-y-1 text-xs">
        <p className="font-semibold text-foreground">
          Receita mensal estimada: <span className="text-primary">{formatEur(monthlyRevenueEur)}</span>
        </p>
        <p className="text-muted-foreground">
          {formatEur(VIP_MONTHLY_PRICE_EUR)}/mês por VIP, com IVA incluído. Não conta o admin.
        </p>
      </div>
    </StatCard>
  );
}
