"use server";

import { createClient } from "@/shared/api/supabaseServer";
import { revalidatePath } from "next/cache";
import { hasVipAccess } from "@/entities/user/model/vip";

const VALID_MODES = ["intelectual", "profissional", "atrevido"];
const VIP_REQUIRED_ERROR = "Saucy Mode is exclusive to Tickle VIP subscribers.";

type ServerSupabase = Awaited<ReturnType<typeof createClient>>;

export interface ChatActionResult {
  success: boolean;
  id?: string;
  error?: string;
  /** true quando o pedido foi recusado por o Modo Atrevido exigir VIP. */
  vipRequired?: boolean;
}

/**
 * Valida o modo e bloqueia o Modo Atrevido a quem não tem VIP ativo (nem é admin).
 * Devolve null se o modo é permitido, ou o erro a devolver ao cliente.
 */
async function checkModeAllowed(
  supabase: ServerSupabase,
  userId: string,
  mode: string
): Promise<ChatActionResult | null> {
  if (!VALID_MODES.includes(mode)) {
    return { success: false, error: "Invalid mode." };
  }
  if (mode !== "atrevido") return null;

  const { data: profile } = await supabase
    .from("users")
    .select("role, is_vip, vip_expires_at")
    .eq("id", userId)
    .maybeSingle();

  if (!hasVipAccess(profile)) {
    return { success: false, error: VIP_REQUIRED_ERROR, vipRequired: true };
  }
  return null;
}

export async function createChat(mode: string, title: string = "New Chat"): Promise<ChatActionResult> {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return { success: false, error: "Not authenticated." };

    const modeError = await checkModeAllowed(supabase, user.id, mode);
    if (modeError) return modeError;

    const { data, error } = await supabase
      .from("chats")
      .insert({ user_id: user.id, mode: mode, title })
      .select("id")
      .single();

    if (error || !data) return { success: false, error: error?.message || "Error creating chat." };

    return { success: true, id: data.id };
  } catch {
    return { success: false, error: "Internal server error." };
  }
}

export async function deleteChat(chatId: string) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return { success: false, error: "Not authenticated." };

    const { error } = await supabase
      .from("chats")
      .delete()
      .eq("id", chatId)
      .eq("user_id", user.id);

    if (error) return { success: false, error: error.message };

    revalidatePath("/chat");
    return { success: true };
  } catch {
    return { success: false, error: "Internal server error." };
  }
}

export async function updateChatMode(chatId: string, mode: string): Promise<ChatActionResult> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: "Not authenticated." };

    const modeError = await checkModeAllowed(supabase, user.id, mode);
    if (modeError) return modeError;

    const { error } = await supabase
      .from("chats")
      .update({ mode })
      .eq("id", chatId)
      .eq("user_id", user.id);

    if (error) return { success: false, error: error.message };

    revalidatePath("/chat");
    return { success: true };
  } catch {
    return { success: false, error: "Internal server error." };
  }
}


