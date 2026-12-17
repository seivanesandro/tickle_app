"use server";

import { createClient } from "@/shared/api/supabaseServer";
import { createAdminClient } from "@/shared/api/supabaseAdmin";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Denúncia de uma resposta da IA (exigência da Google Play para apps com conteúdo gerado por IA).
 * Só se pode denunciar mensagens 'assistant' das próprias conversas. Fica guardada em public.reports,
 * que só o servidor (service role) lê e escreve.
 */
export async function reportAiMessage(messageId: string): Promise<{ success: boolean; error?: string }> {
  try {
    if (!messageId || !UUID_REGEX.test(messageId)) {
      return { success: false, error: "This message can't be reported yet. Please reload the page and try again." };
    }

    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) return { success: false, error: "Not authenticated." };

    // O RLS de messages/chats garante que só encontramos mensagens das conversas do próprio utilizador
    const { data: message } = await supabase
      .from("messages")
      .select("id, role, content, chats!inner(mode)")
      .eq("id", messageId)
      .maybeSingle();

    if (!message || message.role !== "assistant") {
      return { success: false, error: "Message not found." };
    }

    const chat = message.chats as unknown as { mode: string } | null;

    const { error: insertError } = await createAdminClient()
      .from("reports")
      .upsert(
        {
          message_id: message.id,
          reporter_id: user.id,
          chat_mode: chat?.mode ?? null,
          message_content: message.content,
        },
        { onConflict: "message_id,reporter_id", ignoreDuplicates: true }
      );

    if (insertError) {
      console.error("Erro ao gravar denúncia:", insertError);
      return { success: false, error: "Could not send the report. Please try again." };
    }

    return { success: true };
  } catch {
    return { success: false, error: "Internal server error." };
  }
}
