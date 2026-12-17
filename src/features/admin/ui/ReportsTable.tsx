"use client";

import { Check, Flag, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { IAdminReport } from "../model/types";
import { formatDateUtc } from "../lib/adminStats";

// Regra de cores: "Marcar como revista" = primary; "Apagar" = vermelho (destructive).

const MODE_LABELS: Record<string, string> = {
  intelectual: "🧠 Intelectual",
  profissional: "💼 Profissional",
  atrevido: "🌶️ Atrevido",
};

interface ReportsTableProps {
  reports: IAdminReport[];
  busyReportId: string | null;
  onMarkReviewed: (report: IAdminReport) => void;
  onDelete: (report: IAdminReport) => void;
}

export function ReportsTable({ reports, busyReportId, onMarkReviewed, onDelete }: ReportsTableProps) {
  const openCount = reports.filter((r) => r.status === "open").length;

  return (
    <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b flex items-center gap-2">
        <Flag className="h-5 w-5 text-primary" />
        <h2 className="text-base font-bold">
          Denúncias de Respostas da IA ({openCount} por rever)
        </h2>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-muted/50 text-xs uppercase text-muted-foreground border-b">
            <tr>
              <th className="px-6 py-3.5 font-semibold">Data</th>
              <th className="px-6 py-3.5 font-semibold">Utilizador</th>
              <th className="px-6 py-3.5 font-semibold">Modo</th>
              <th className="px-6 py-3.5 font-semibold">Resposta denunciada</th>
              <th className="px-6 py-3.5 font-semibold text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {reports.map((r) => {
              const isBusy = busyReportId === r.id;
              return (
                <tr key={r.id} className={r.status === "reviewed" ? "opacity-60" : "hover:bg-accent/30"}>
                  <td className="px-6 py-4 whitespace-nowrap text-muted-foreground">{formatDateUtc(r.created_at)}</td>
                  <td className="px-6 py-4">{r.reporter_email ?? "(conta apagada)"}</td>
                  <td className="px-6 py-4 whitespace-nowrap">{r.chat_mode ? MODE_LABELS[r.chat_mode] ?? r.chat_mode : "—"}</td>
                  <td className="px-6 py-4 max-w-md">
                    <p className="line-clamp-3 whitespace-pre-wrap text-xs" title={r.message_content ?? ""}>
                      {r.message_content || "(sem texto, só imagem)"}
                    </p>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="inline-flex items-center gap-2 justify-end">
                      {r.status === "open" ? (
                        <Button size="sm" disabled={isBusy} onClick={() => onMarkReviewed(r)}>
                          {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Check className="mr-1.5 h-4 w-4" />Marcar como revista</>}
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">Revista</span>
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

            {reports.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-8 text-center text-muted-foreground">
                  Nenhuma denúncia recebida.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
