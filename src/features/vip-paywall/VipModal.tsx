"use client";

import Link from "next/link";
import { Crown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DEFAULT_VIP_DAILY_LIMIT, GLOBAL_DAILY_FREE_LIMIT, VIP_MONTHLY_PRICE_EUR } from "@/entities/user/model/vip";

export type VipModalReason = "saucy_locked" | "daily_limit";

interface VipModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reason?: VipModalReason;
}

const PRICE_LABEL = VIP_MONTHLY_PRICE_EUR.toLocaleString("en-IE", { style: "currency", currency: "EUR" });

const BENEFITS = [
  "🌶️ Uncensored Saucy Mode (Level 1 & Level 2, 18+)",
  `💬 No ${GLOBAL_DAILY_FREE_LIMIT} free messages cap (up to ${DEFAULT_VIP_DAILY_LIMIT} messages/day just for you)`,
  "📸 Send and generate images in Saucy Mode",
  "🔒 Private, discreet and cancel anytime",
];

/**
 * Janela "Torna-te Tickle VIP" (Tarefa 2.1).
 * Sem pagamentos online (Stripe suspenso, ver documents/tickle_V_4.0.md): o utilizador pede o VIP na
 * página /vip e o admin ativa-o (ou recusa) no /admin.
 */
export function VipModal({ open, onOpenChange, reason = "saucy_locked" }: VipModalProps) {
  const title =
    reason === "daily_limit" ? "🔓 Daily Free Limit Reached" : "🌶️ Unlock Saucy Mode 18+";
  const description =
    reason === "daily_limit"
      ? "Today's free messages are used up. With Tickle VIP you can keep chatting."
      : "Saucy Mode is exclusive to Tickle VIP subscribers.";


  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md border-primary/40 shadow-[0_0_25px_rgba(57,255,20,0.15)]">
        <DialogHeader>
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-primary shadow-[0_0_15px_rgba(57,255,20,0.3)]">
            <Crown className="h-6 w-6" />
          </div>
          <DialogTitle className="text-center text-lg">{title}</DialogTitle>
          <DialogDescription className="text-center">{description}</DialogDescription>
        </DialogHeader>

        <ul className="space-y-2.5 rounded-lg border border-border bg-muted/40 p-4 text-sm">
          {BENEFITS.map((benefit) => (
            <li key={benefit}>{benefit}</li>
          ))}
        </ul>

        <p className="text-center">
          <span className="text-3xl font-extrabold text-primary">{PRICE_LABEL}</span>
          <span className="text-muted-foreground"> / month</span>
        </p>

        <DialogFooter className="flex-col gap-2 sm:flex-col sm:justify-center">
          <Button asChild className="w-full font-bold" size="lg">
            <Link href="/vip" onClick={() => onOpenChange(false)}>
              <Crown className="mr-2 h-4 w-4" />
              Request VIP
            </Link>
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Online payments aren&apos;t available yet. Send a VIP request and we&apos;ll activate VIP on your
            account.
          </p>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
