"use client";

import { Crown, Loader2, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { IAdminVipRequest } from "../model/types";
import { formatDateUtc } from "../lib/adminStats";

// O admin lê o pedido e decide: "Ativar VIP" ou "Recusar" (ações = primary). "Apagar" = vermelho.

interface VipRequestsTableProps {
  requests: IAdminVipRequest[];
  busyRequestId: string | null;
  onDecide: (request: IAdminVipRequest, approve: boolean) => void;
  onDelete: (request: IAdminVipRequest) => void;
}

const STATUS_LABELS: Record<IAdminVipRequest["status"], string> = {
  pending: "Por decidir",
  approved: "✅ VIP ativado",
  rejected: "❌ Recusado",
};

export function VipRequestsTable({ requests, busyRequestId, onDecide, onDelete }: VipRequestsTableProps) {
  const pendingCount = requests.filter((r) => r.status === "pending").length;

  return (
    <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b flex items-center gap-2">
        <Crown className="h-5 w-5 text-primary" />
        <h2 className="text-base font-bold">Pedidos de VIP ({pendingCount} por decidir)</h2>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-muted/50 text-xs uppercase text-muted-foreground border-b">
            <tr>
              <th className="px-6 py-3.5 font-semibold">Data</th>
              <th className="px-6 py-3.5 font-semibold">Utilizador</th>
              <th className="px-6 py-3.5 font-semibold">Mensagem</th>
              <th className="px-6 py-3.5 font-semibold text-right">Decisão</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {requests.map((r) => {
              const isBusy = busyRequestId === r.id;
              return (
                <tr key={r.id} className={r.status === "pending" ? "hover:bg-accent/30" : "opacity-60"}>
                  <td className="px-6 py-4 whitespace-nowrap text-muted-foreground">{formatDateUtc(r.created_at)}</td>
                  <td className="px-6 py-4">{r.user_email ?? "(conta apagada)"}</td>
                  <td className="px-6 py-4 max-w-md">
                    <p className="line-clamp-3 whitespace-pre-wrap text-xs" title={r.message ?? ""}>
                      {r.message || <span className="italic text-muted-foreground">(sem mensagem)</span>}
                    </p>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="inline-flex items-center gap-2 justify-end">
                      {r.status === "pending" ? (
                        <>
                          <Button size="sm" disabled={isBusy} onClick={() => onDecide(r, true)}>
                            {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Crown className="mr-1.5 h-4 w-4" />Ativar VIP</>}
                          </Button>
                          <Button size="sm" disabled={isBusy} onClick={() => onDecide(r, false)}>
                            <X className="mr-1.5 h-4 w-4" />
                            Recusar
                          </Button>
                        </>
                      ) : (
                        <span className="text-xs font-semibold">{STATUS_LABELS[r.status]}</span>
                      )}
                      <Button variant="destructive" size="sm" disabled={isBusy} onClick={() => onDelete(r)}>
                        <Trash2 className="mr-1.5 h-4 w-4" />
                        Apagar
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}

            {requests.length === 0 && (
              <tr>
                <td colSpan={4} className="px-6 py-8 text-center text-muted-foreground">
                  Nenhum pedido de VIP.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
