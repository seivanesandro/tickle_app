"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/shared/api/supabaseServer";
import { createAdminClient, deleteUserAccountData, resetPollinationsStatus } from "@/shared/api/supabaseAdmin";
import { VIP_MANUAL_DURATION_DAYS } from "@/entities/user/model/vip";
import type { SubscriptionProvider } from "@/entities/user/model/types";

type AdminCheck =
  | { ok: true; adminId: string; supabaseAdmin: ReturnType<typeof createAdminClient> }
  | { ok: false; error: string };

/**
 * Confirma que quem chama está autenticado e tem role === 'admin' na base de dados.
 * Todas as Server Actions do /admin têm de passar por aqui antes de alterar dados.
 */
async function requireAdmin(): Promise<AdminCheck> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "Não autenticado." };
  }

  const supabaseAdmin = createAdminClient();
  const { data: callerProfile, error: roleError } = await supabaseAdmin
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single();

  if (roleError || callerProfile?.role !== "admin") {
    return { ok: false, error: "Acesso negado. Apenas administradores podem fazer esta ação." };
  }

  return { ok: true, adminId: user.id, supabaseAdmin };
}

export async function deleteUserByAdmin(targetUserId: string) {
  try {
    if (!targetUserId) {
      return { success: false, error: "ID de utilizador inválido." };
    }

    const check = await requireAdmin();
    if (!check.ok) return { success: false, error: check.error };
    const { adminId } = check;

    // Proteção para o admin não apagar a própria conta
    if (targetUserId === adminId) {
      return {
        success: false,
        error: "Não podes apagar a tua própria conta de administrador.",
      };
    }

    // Imagens, perfil (CASCADE de conversas, mensagens, notificações e denúncias) e conta de autenticação
    const result = await deleteUserAccountData(targetUserId);
    if (!result.success) {
      return { success: false, error: `Erro ao apagar a conta: ${result.error}` };
    }

    revalidatePath("/admin");
    revalidatePath("/chat");
    return { success: true };
  } catch {
    return { success: false, error: "Erro interno ao apagar utilizador." };
  }
}

export async function resetPollinationsApiByAdmin() {
  try {
    const check = await requireAdmin();
    if (!check.ok) return { success: false, error: check.error };

    const status = await resetPollinationsStatus();
    revalidatePath("/admin");
    return { success: true, status };
  } catch {
    return { success: false, error: "Erro interno ao reiniciar estado da API Pollinations." };
  }
}

/** Marca uma denúncia como revista (fica no histórico). */
export async function markReportReviewedByAdmin(reportId: string) {
  try {
    if (!reportId) return { success: false, error: "ID de denúncia inválido." };

    const check = await requireAdmin();
    if (!check.ok) return { success: false, error: check.error };

    const { error } = await check.supabaseAdmin
      .from("reports")
      .update({ status: "reviewed" })
      .eq("id", reportId);

    if (error) return { success: false, error: `Erro ao atualizar a denúncia: ${error.message}` };

    revalidatePath("/admin");
    return { success: true };
  } catch {
    return { success: false, error: "Erro interno ao atualizar a denúncia." };
  }
}

/** Apaga uma denúncia de vez. */
export async function deleteReportByAdmin(reportId: string) {
  try {
    if (!reportId) return { success: false, error: "ID de denúncia inválido." };

    const check = await requireAdmin();
    if (!check.ok) return { success: false, error: check.error };

    const { error } = await check.supabaseAdmin.from("reports").delete().eq("id", reportId);

    if (error) return { success: false, error: `Erro ao apagar a denúncia: ${error.message}` };

    revalidatePath("/admin");
    return { success: true };
  } catch {
    return { success: false, error: "Erro interno ao apagar a denúncia." };
  }
}

/**
 * Ativa (30 dias, origem 'manual_admin') ou remove o VIP de um utilizador normal.
 * O admin não precisa: tem sempre acesso VIP pelo role.
 */
export async function toggleUserVipByAdmin(targetUserId: string, makeVip: boolean) {
  try {
    if (!targetUserId) {
      return { success: false, error: "ID de utilizador inválido." };
    }

    const check = await requireAdmin();
    if (!check.ok) return { success: false, error: check.error };
    const { supabaseAdmin } = check;

    const { data: target, error: targetError } = await supabaseAdmin
      .from("users")
      .select("id, role")
      .eq("id", targetUserId)
      .single();

    if (targetError || !target) {
      return { success: false, error: "Utilizador não encontrado." };
    }
    if (target.role === "admin") {
      return { success: false, error: "A conta admin já tem acesso VIP pelo role." };
    }

    const vipFields: {
      is_vip: boolean;
      subscription_provider: SubscriptionProvider;
      vip_expires_at: string | null;
    } = makeVip
      ? {
          is_vip: true,
          subscription_provider: "manual_admin",
          vip_expires_at: new Date(Date.now() + VIP_MANUAL_DURATION_DAYS * 24 * 60 * 60 * 1000).toISOString(),
        }
      : {
          is_vip: false,
          subscription_provider: "none",
          vip_expires_at: null,
        };

    const { error: updateError } = await supabaseAdmin
      .from("users")
      .update(vipFields)
      .eq("id", targetUserId);

    if (updateError) {
      return { success: false, error: `Erro ao atualizar o VIP: ${updateError.message}` };
    }

    revalidatePath("/admin");
    revalidatePath("/chat");
    return { success: true, vip: vipFields };
  } catch {
    return { success: false, error: "Erro interno ao atualizar o VIP." };
  }
}
