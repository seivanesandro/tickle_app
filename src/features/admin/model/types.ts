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
