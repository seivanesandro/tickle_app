"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/shared/api/supabaseServer";
import { createAdminClient } from "@/shared/api/supabaseAdmin";
import { hasVipAccess } from "@/entities/user/model/vip";
import { VIP_REQUEST_MESSAGE_MAX } from "./model";

/**
 * Grava um pedido de VIP em public.vip_requests (só o servidor lê e escreve).
 * Só um pedido pendente por conta; quem já tem VIP (ou é admin) não precisa de pedir.
 */
export async function sendVipRequest(input: {
  message?: string;
  confirmedAdult: boolean;
}): Promise<{ success: boolean; error?: string }> {
  try {
    if (!input.confirmedAdult) {
      return { success: false, error: "Please confirm you are 18 or older." };
    }
    const message = (input.message ?? "").trim();
    if (message.length > VIP_REQUEST_MESSAGE_MAX) {
      return { success: false, error: `The message is too long (max ${VIP_REQUEST_MESSAGE_MAX} characters).` };
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { success: false, error: "Please log in first." };

    const supabaseAdmin = createAdminClient();

    const { data: profile } = await supabaseAdmin
      .from("users")
      .select("role, is_vip, vip_expires_at")
      .eq("id", user.id)
      .single();
    if (hasVipAccess(profile)) {
      return { success: false, error: "You already have VIP access." };
    }

    const { data: pending } = await supabaseAdmin
      .from("vip_requests")
      .select("id")
      .eq("user_id", user.id)
      .eq("status", "pending")
      .maybeSingle();
    if (pending) return { success: true }; // já existe um pedido à espera: não duplica

    const { error } = await supabaseAdmin.from("vip_requests").insert({
      user_id: user.id,
      message: message || null,
    });

    if (error) {
      console.error("Erro ao gravar pedido de VIP:", error);
      return { success: false, error: "Could not send your request. Please try again." };
    }

    revalidatePath("/vip");
    revalidatePath("/admin");
    return { success: true };
  } catch {
    return { success: false, error: "Internal server error." };
  }
}
