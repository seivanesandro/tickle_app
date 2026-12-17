"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Crown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { sendVipRequest } from "./actions";
import { VIP_REQUEST_MESSAGE_MAX } from "./model";

/** Formulário do pedido de VIP: mensagem opcional + confirmação de maioridade. */
export function VipRequestForm() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [confirmedAdult, setConfirmedAdult] = useState(false);
  const [isSending, setIsSending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSending || !confirmedAdult) return;
    setIsSending(true);
    try {
      const res = await sendVipRequest({ message, confirmedAdult });
      if (res.success) {
        toast.success("VIP request sent!");
        router.refresh(); // a página passa a mostrar "Request received"
      } else {
        toast.error("Request not sent", { description: res.error });
      }
    } catch {
      toast.error("Connection error. Please try again.");
    } finally {
      setIsSending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 rounded-xl border bg-card p-5 shadow-sm">
      <div className="space-y-2">
        <Label htmlFor="vip-message">Message (optional)</Label>
        <Textarea
          id="vip-message"
          rows={4}
          maxLength={VIP_REQUEST_MESSAGE_MAX}
          placeholder="Anything you'd like to tell us?"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <p className="text-right text-xs text-muted-foreground">
          {message.length}/{VIP_REQUEST_MESSAGE_MAX}
        </p>
      </div>

      <label className="flex items-start gap-3 text-sm cursor-pointer">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
          checked={confirmedAdult}
          onChange={(e) => setConfirmedAdult(e.target.checked)}
        />
        <span>I confirm I am 18 or older.</span>
      </label>

      <Button type="submit" className="w-full font-bold" size="lg" disabled={isSending || !confirmedAdult}>
        {isSending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Crown className="mr-2 h-4 w-4" />}
        Send VIP request
      </Button>
    </form>
  );
}
