"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { IUser } from "@/entities/user/model/types";
import type { IAdminReport, IAdminVipRequest } from "@/features/admin/model/types";
import type { PollinationsStatus } from "@/shared/api/supabaseAdmin";
import {
  decideVipRequestByAdmin,
  deleteVipRequestByAdmin,
  deleteReportByAdmin,
  deleteUserByAdmin,
  markReportReviewedByAdmin,
  resetPollinationsApiByAdmin,
  toggleUserVipByAdmin,
} from "@/features/admin/actions";
import { computeAdminStats } from "@/features/admin/lib/adminStats";
import {
  FreeDailyLimitCard,
  PollinationsCard,
  TotalMessagesCard,
  VipSubscribersCard,
} from "@/features/admin/ui/AdminStatCards";
import { UsersTable } from "@/features/admin/ui/UsersTable";
import { ReportsTable } from "@/features/admin/ui/ReportsTable";
import { VipRequestsTable } from "@/features/admin/ui/VipRequestsTable";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useIdleTimeout } from "@/features/auth/useIdleTimeout";

interface AdminClientProps {
  currentAdminId: string;
  initialUsers: IUser[];
  initialReports: IAdminReport[];
  initialVipRequests: IAdminVipRequest[];
  dailyLimit: number;
  initialPollinationsStatus: PollinationsStatus;
  hasPollinationsKey: boolean;
}

export function AdminClient({
  currentAdminId,
  initialUsers,
  initialReports,
  initialVipRequests,
  dailyLimit,
  initialPollinationsStatus,
  hasPollinationsKey,
}: AdminClientProps) {
  const router = useRouter();

  // Logout automático após 30 minutos de inatividade (também em /admin)
  useIdleTimeout(30);

  const [users, setUsers] = useState<IUser[]>(initialUsers);
  const [pollinations, setPollinations] = useState<PollinationsStatus>(initialPollinationsStatus);
  const [isResettingPollinations, setIsResettingPollinations] = useState(false);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [togglingVipUserId, setTogglingVipUserId] = useState<string | null>(null);
  const [reports, setReports] = useState<IAdminReport[]>(initialReports);
  const [busyReportId, setBusyReportId] = useState<string | null>(null);
  const [vipRequests, setVipRequests] = useState<IAdminVipRequest[]>(initialVipRequests);
  const [busyVipRequestId, setBusyVipRequestId] = useState<string | null>(null);

  const todayUtc = new Date().toISOString().slice(0, 10);
  const stats = computeAdminStats(users, todayUtc);

  async function handleResetPollinations() {
    setIsResettingPollinations(true);
    try {
      const res = await resetPollinationsApiByAdmin();
      if (res.success && res.status) {
        setPollinations(res.status);
        toast.success("API Pollinations reativada!", {
          description: "O contador de imagens foi reiniciado para 0.",
        });
        router.refresh();
      } else {
        toast.error("Erro ao reiniciar API Pollinations", { description: res.error });
      }
    } catch {
      toast.error("Erro de ligação ao servidor.");
    } finally {
      setIsResettingPollinations(false);
    }
  }

  async function handleDeleteUser(targetUser: IUser) {
    if (targetUser.id === currentAdminId) {
      toast.error("Operação bloqueada", {
        description: "Não podes apagar a tua própria conta de administrador.",
      });
      return;
    }

    setDeletingUserId(targetUser.id);
    try {
      const res = await deleteUserByAdmin(targetUser.id);
      if (res.success) {
        setUsers((prev) => prev.filter((u) => u.id !== targetUser.id));
        setConfirmDeleteUserId(null);
        toast.success("Utilizador apagado com sucesso!", {
          description: `A conta ${targetUser.email} foi removida da base de dados.`,
        });
        router.refresh();
      } else {
        toast.error("Erro ao apagar utilizador", { description: res.error });
      }
    } catch {
      toast.error("Erro de ligação ao servidor.");
    } finally {
      setDeletingUserId(null);
    }
  }

  async function handleToggleVip(targetUser: IUser, makeVip: boolean) {
    setTogglingVipUserId(targetUser.id);
    try {
      const res = await toggleUserVipByAdmin(targetUser.id, makeVip);
      if (res.success && res.vip) {
        const vip = res.vip;
        setUsers((prev) => prev.map((u) => (u.id === targetUser.id ? { ...u, ...vip } : u)));
        if (makeVip) {
          setVipRequests((prev) =>
            prev.map((r) => (r.user_id === targetUser.id && r.status === "pending" ? { ...r, status: "approved" } : r))
          );
        }
        toast.success(makeVip ? "VIP ativado!" : "VIP removido", {
          description: makeVip
            ? `${targetUser.email} tem VIP durante 30 dias.`
            : `${targetUser.email} voltou ao plano grátis.`,
        });
        router.refresh();
      } else {
        toast.error("Erro ao atualizar o VIP", { description: res.error });
      }
    } catch {
      toast.error("Erro de ligação ao servidor.");
    } finally {
      setTogglingVipUserId(null);
    }
  }

  async function handleMarkReportReviewed(report: IAdminReport) {
    setBusyReportId(report.id);
    try {
      const res = await markReportReviewedByAdmin(report.id);
      if (res.success) {
        setReports((prev) => prev.map((r) => (r.id === report.id ? { ...r, status: "reviewed" } : r)));
        toast.success("Denúncia marcada como revista.");
      } else {
        toast.error("Erro ao atualizar a denúncia", { description: res.error });
      }
    } catch {
      toast.error("Erro de ligação ao servidor.");
    } finally {
      setBusyReportId(null);
    }
  }

  async function handleDeleteReport(report: IAdminReport) {
    setBusyReportId(report.id);
    try {
      const res = await deleteReportByAdmin(report.id);
      if (res.success) {
        setReports((prev) => prev.filter((r) => r.id !== report.id));
        toast.success("Denúncia apagada.");
      } else {
        toast.error("Erro ao apagar a denúncia", { description: res.error });
      }
    } catch {
      toast.error("Erro de ligação ao servidor.");
    } finally {
      setBusyReportId(null);
    }
  }

  async function handleDecideVipRequest(request: IAdminVipRequest, approve: boolean) {
    setBusyVipRequestId(request.id);
    try {
      const res = await decideVipRequestByAdmin(request.id, approve);
      if (res.success) {
        if (approve && res.vip) {
          const vip = res.vip;
          setUsers((prev) => prev.map((u) => (u.id === request.user_id ? { ...u, ...vip } : u)));
          setVipRequests((prev) =>
            prev.map((r) => (r.user_id === request.user_id && r.status === "pending" ? { ...r, status: "approved" } : r))
          );
          toast.success("VIP ativado!", { description: `${request.user_email ?? "O utilizador"} tem VIP durante 30 dias.` });
        } else {
          setVipRequests((prev) => prev.map((r) => (r.id === request.id ? { ...r, status: "rejected" } : r)));
          toast.success("Pedido recusado.");
        }
        router.refresh();
      } else {
        toast.error("Erro ao decidir o pedido", { description: res.error });
      }
    } catch {
      toast.error("Erro de ligação ao servidor.");
    } finally {
      setBusyVipRequestId(null);
    }
  }

  async function handleDeleteVipRequest(request: IAdminVipRequest) {
    setBusyVipRequestId(request.id);
    try {
      const res = await deleteVipRequestByAdmin(request.id);
      if (res.success) {
        setVipRequests((prev) => prev.filter((r) => r.id !== request.id));
        toast.success("Pedido apagado.");
      } else {
        toast.error("Erro ao apagar o pedido", { description: res.error });
      }
    } catch {
      toast.error("Erro de ligação ao servidor.");
    } finally {
      setBusyVipRequestId(null);
    }
  }

  return (
    <div className="min-h-[100dvh] w-full bg-background text-foreground flex flex-col font-sans">
      {/* HEADER */}
      <header className="border-b bg-card px-4 py-4 md:px-8 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-primary/15 border border-primary/40 flex items-center justify-center text-primary shadow-[0_0_12px_rgba(57,255,20,0.2)]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg md:text-xl font-bold tracking-tight">Painel de Administração</h1>
            <p className="text-xs text-muted-foreground">
              Gestão de utilizadores e controlo global de mensagens do Tickle AI
            </p>
          </div>
        </div>

        <Button asChild size="sm">
          <Link href="/chat">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Voltar ao Chat
          </Link>
        </Button>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 md:p-8 space-y-8">
        {/* CONTADORES (ordem: total, limite gratuito, imagens, VIP) */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          <TotalMessagesCard total={stats.totalAllTimeMessages} />
          <FreeDailyLimitCard
            freeMessagesToday={stats.freeMessagesToday}
            vipMessagesToday={stats.vipMessagesToday}
            dailyLimit={dailyLimit}
          />
          <PollinationsCard
            status={pollinations}
            hasKey={hasPollinationsKey}
            isResetting={isResettingPollinations}
            onReset={handleResetPollinations}
          />
          <VipSubscribersCard
            activeVipCount={stats.activeVipCount}
            monthlyRevenueEur={stats.monthlyRevenueEur}
          />
        </div>

        {/* PEDIDOS DE VIP (página /vip): o admin ativa ou recusa */}
        <VipRequestsTable
          requests={vipRequests}
          busyRequestId={busyVipRequestId}
          onDecide={handleDecideVipRequest}
          onDelete={handleDeleteVipRequest}
        />

        {/* TABELA DE UTILIZADORES */}
        <UsersTable
          users={users}
          currentAdminId={currentAdminId}
          todayUtc={todayUtc}
          confirmDeleteUserId={confirmDeleteUserId}
          deletingUserId={deletingUserId}
          togglingVipUserId={togglingVipUserId}
          onAskDelete={setConfirmDeleteUserId}
          onDelete={handleDeleteUser}
          onToggleVip={handleToggleVip}
        />

        {/* DENÚNCIAS DE RESPOSTAS DA IA (exigência da Google Play) */}
        <ReportsTable
          reports={reports}
          busyReportId={busyReportId}
          onMarkReviewed={handleMarkReportReviewed}
          onDelete={handleDeleteReport}
        />
      </main>
    </div>
  );
}
