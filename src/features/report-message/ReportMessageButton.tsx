"use client";

import { useState } from "react";
import { Flag, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { reportAiMessage } from "./actions";

/** Bandeira discreta para denunciar uma resposta da IA (exigência da Google Play). */
export function ReportMessageButton({ messageId }: { messageId: string }) {
  const [status, setStatus] = useState<"idle" | "sending" | "reported">("idle");

  async function handleReport() {
    if (status !== "idle") return;
    setStatus("sending");
    const res = await reportAiMessage(messageId);
    if (res.success) {
      setStatus("reported");
      toast.success("Thank you. This message was flagged for review by our safety team.");
    } else {
      setStatus("idle");
      toast.error("Report failed", { description: res.error });
    }
  }

  return (
    <button
      type="button"
      onClick={handleReport}
      disabled={status !== "idle"}
      title={status === "reported" ? "Reported" : "Report AI content"}
      aria-label={status === "reported" ? "Reported" : "Report AI content"}
      className="self-end inline-flex items-center gap-1 text-[11px] text-primary/60 hover:text-primary disabled:hover:text-primary/60 transition-colors"
    >
      {status === "sending" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Flag className="h-3 w-3" />}
      {status === "reported" && <span>Reported</span>}
    </button>
  );
}
