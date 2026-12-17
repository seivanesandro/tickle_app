import { redirect } from "next/navigation";
import { createClient } from "@/shared/api/supabaseServer";
import {
  createAdminClient,
  GLOBAL_DAILY_FREE_LIMIT,
  getPollinationsStatus,
  resetExpiredDailyCounts,
} from "@/shared/api/supabaseAdmin";
import { env } from "@/shared/config/env";
import { AdminClient } from "./AdminClient";
import { IUser } from "@/entities/user/model/types";
import type { IAdminReport } from "@/features/admin/model/types";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export default async function AdminPage() {
  const supabase = await createClient();

  // 1. Verificar autenticação
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  const supabaseAdmin = createAdminClient();

  // 2. Verificar se o utilizador autenticado tem role === 'admin'
  const { data: currentProfile } = await supabaseAdmin
    .from("users")
    .select("id, role")
    .eq("id", user.id)
    .single();

  if (!currentProfile || currentProfile.role !== "admin") {
    redirect("/chat");
  }

  // 3. Garantir reset automático de daily_message_count a 0 para todos os utilizadores se mudou o dia (00:00 UTC)
  await resetExpiredDailyCounts();

  // 4. Obter todos os utilizadores registados e estado da API Pollinations em paralelo
  const [{ data: allUsersData }, pollinationsStatus, { data: reportsData }] = await Promise.all([
    supabaseAdmin
      .from("users")
      .select(
        "id, email, role, is_locked, message_count, daily_message_count, last_message_date, created_at, is_vip, vip_expires_at, vip_daily_limit, subscription_provider"
      )
      .order("created_at", { ascending: false }),
    getPollinationsStatus(),
    // Denúncias de respostas da IA: por rever primeiro, depois as mais recentes
    supabaseAdmin
      .from("reports")
      .select("id, message_id, chat_mode, message_content, status, created_at, users(email)")
      .order("status", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const allUsers: IUser[] = (allUsersData as IUser[]) || [];
  const reports: IAdminReport[] = (reportsData || []).map((r) => ({
    id: r.id,
    message_id: r.message_id,
    chat_mode: r.chat_mode,
    message_content: r.message_content,
    status: r.status,
    created_at: r.created_at,
    reporter_email: (r.users as unknown as { email: string } | null)?.email ?? null,
  }));

  return (
    <AdminClient
      currentAdminId={user.id}
      initialUsers={allUsers}
      initialReports={reports}
      dailyLimit={GLOBAL_DAILY_FREE_LIMIT}
      initialPollinationsStatus={pollinationsStatus}
      hasPollinationsKey={Boolean(env.POLLINATIONS_API_KEY)}
    />
  );
}
