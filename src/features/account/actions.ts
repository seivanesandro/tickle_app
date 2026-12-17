"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/shared/api/supabaseServer";
import { createAdminClient, deleteUserAccountData } from "@/shared/api/supabaseAdmin";

/**
 * "Delete my account": o utilizador apaga a própria conta e todos os dados (exigência da Google Play
 * para apps em que se cria conta). A conta admin está protegida e não pode ser apagada por aqui.
 */
export async function deleteMyAccount(): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) return { success: false, error: "Not authenticated." };

    const { data: profile } = await createAdminClient()
      .from("users")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.role === "admin") {
      return { success: false, error: "The administrator account can't be deleted from the app." };
    }

    const result = await deleteUserAccountData(user.id);
    if (!result.success) {
      console.error("Erro ao apagar a própria conta:", result.error);
      return { success: false, error: "Could not delete your account. Please try again or contact support." };
    }

    // Limpar os cookies de sessão (a conta já não existe; ignorar erros do pedido ao Auth)
    try {
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      /* ignorar */
    }

    revalidatePath("/chat");
    return { success: true };
  } catch {
    return { success: false, error: "Internal server error." };
  }
}
