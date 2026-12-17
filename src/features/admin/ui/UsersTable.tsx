"use client";

import { Crown, Loader2, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { IUser } from "@/entities/user/model/types";
import { getTodayMessageCount, hasActiveVip } from "@/entities/user/model/vip";
import { formatDateUtc } from "../lib/adminStats";

// Regra de cores dos botões no /admin:
//  - ações (ativar, remover VIP, cancelar, reativar...): variante "default" (cor primary)
//  - apagar: variante "destructive" (vermelho)

interface UsersTableProps {
  users: IUser[];
  currentAdminId: string;
  todayUtc: string;
  confirmDeleteUserId: string | null;
  deletingUserId: string | null;
  togglingVipUserId: string | null;
  onAskDelete: (userId: string | null) => void;
  onDelete: (user: IUser) => void;
  onToggleVip: (user: IUser, makeVip: boolean) => void;
}

export function UsersTable({
  users,
  currentAdminId,
  todayUtc,
  confirmDeleteUserId,
  deletingUserId,
  togglingVipUserId,
  onAskDelete,
  onDelete,
  onToggleVip,
}: UsersTableProps) {
  return (
    <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b flex items-center gap-2">
        <Users className="h-5 w-5 text-primary" />
        <h2 className="text-base font-bold">Utilizadores Registados ({users.length})</h2>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-muted/50 text-xs uppercase text-muted-foreground border-b">
            <tr>
              <th className="px-6 py-3.5 font-semibold">Email Registado</th>
              <th className="px-6 py-3.5 font-semibold">Plano</th>
              <th className="px-6 py-3.5 font-semibold text-center">Mensagens Hoje</th>
              <th className="px-6 py-3.5 font-semibold text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {users.map((u) => (
              <UserRow
                key={u.id}
                user={u}
                isProtectedAdmin={u.id === currentAdminId || u.role === "admin"}
                messagesToday={getTodayMessageCount(u, todayUtc)}
                isConfirmingDelete={confirmDeleteUserId === u.id}
                isDeleting={deletingUserId === u.id}
                isTogglingVip={togglingVipUserId === u.id}
                onAskDelete={onAskDelete}
                onDelete={onDelete}
                onToggleVip={onToggleVip}
              />
            ))}

            {users.length === 0 && (
              <tr>
                <td colSpan={4} className="px-6 py-8 text-center text-muted-foreground">
                  Nenhum utilizador encontrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface UserRowProps {
  user: IUser;
  isProtectedAdmin: boolean;
  messagesToday: number;
  isConfirmingDelete: boolean;
  isDeleting: boolean;
  isTogglingVip: boolean;
  onAskDelete: (userId: string | null) => void;
  onDelete: (user: IUser) => void;
  onToggleVip: (user: IUser, makeVip: boolean) => void;
}

function UserRow({
  user,
  isProtectedAdmin,
  messagesToday,
  isConfirmingDelete,
  isDeleting,
  isTogglingVip,
  onAskDelete,
  onDelete,
  onToggleVip,
}: UserRowProps) {
  const isVip = hasActiveVip(user);
  const isBusy = isDeleting || isTogglingVip;

  return (
    <tr className="hover:bg-accent/30 transition-colors">
      <td className="px-6 py-4 font-medium text-foreground">
        <div className="flex items-center gap-2.5">
          <span className="truncate">{user.email}</span>
          {user.role === "admin" && (
            <span className="inline-flex items-center rounded-md bg-primary/15 px-2 py-0.5 text-[11px] font-bold text-primary border border-primary/30">
              ADMIN
            </span>
          )}
        </div>
      </td>

      <td className="px-6 py-4">
        <PlanBadge user={user} isVip={isVip} />
      </td>

      <td className="px-6 py-4 text-center">
        <span
          className={`inline-flex items-center justify-center min-w-[2rem] rounded-md px-2.5 py-0.5 text-xs font-bold ${
            messagesToday > 0 ? "bg-primary/15 text-primary border border-primary/30" : "bg-muted text-muted-foreground"
          }`}
        >
          {messagesToday}
        </span>
      </td>

      <td className="px-6 py-4 text-right">
        {isProtectedAdmin ? (
          <span className="text-xs text-muted-foreground italic">Conta Admin Protegida</span>
        ) : isConfirmingDelete ? (
          <div className="inline-flex items-center gap-2 justify-end">
            <Button variant="destructive" size="sm" disabled={isBusy} onClick={() => onDelete(user)}>
              {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirmar"}
            </Button>
            <Button size="sm" disabled={isBusy} onClick={() => onAskDelete(null)}>
              Cancelar
            </Button>
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 justify-end">
            <Button size="sm" disabled={isBusy} onClick={() => onToggleVip(user, !isVip)}>
              {isTogglingVip ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <Crown className="mr-1.5 h-4 w-4" />
                  {isVip ? "Remover VIP" : "Ativar VIP"}
                </>
              )}
            </Button>
            <Button variant="destructive" size="sm" disabled={isBusy} onClick={() => onAskDelete(user.id)}>
              <Trash2 className="mr-1.5 h-4 w-4" />
              Apagar
            </Button>
          </div>
        )}
      </td>
    </tr>
  );
}

function PlanBadge({ user, isVip }: { user: IUser; isVip: boolean }) {
  if (user.role === "admin") {
    return (
      <span className="inline-flex items-center rounded-md bg-primary/15 px-2 py-0.5 text-[11px] font-bold text-primary border border-primary/30">
        ⭐ VIP (admin)
      </span>
    );
  }

  if (isVip) {
    return (
      <div className="flex flex-col gap-0.5">
        <span className="inline-flex w-fit items-center rounded-md bg-primary/15 px-2 py-0.5 text-[11px] font-bold text-primary border border-primary/30">
          ⭐ VIP
        </span>
        <span className="text-[11px] text-muted-foreground">
          {user.vip_expires_at ? `até ${formatDateUtc(user.vip_expires_at)}` : "sem data de fim"}
        </span>
      </div>
    );
  }

  return (
    <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-[11px] font-bold text-muted-foreground">
      GRÁTIS
    </span>
  );
}
