/** Denúncia de uma resposta da IA (tabela public.reports), como aparece no /admin. */
export interface IAdminReport {
  id: string;
  message_id: string | null;
  reporter_email: string | null;
  chat_mode: string | null;
  message_content: string | null;
  status: "open" | "reviewed";
  created_at: string;
}

/** Pedido de VIP (tabela public.vip_requests), como aparece no /admin. */
export interface IAdminVipRequest {
  id: string;
  user_id: string;
  user_email: string | null;
  message: string | null;
  status: "pending" | "approved" | "rejected";
  created_at: string;
}
