import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { env } from "@/shared/config/env";

export const GLOBAL_DAILY_FREE_LIMIT = 50;
export const POLLINATIONS_DAILY_IMAGE_LIMIT = 25; // Limite diário da chave Pollinations (renova às 00:00 UTC)
const POLLINATIONS_STATUS_PATH = "_system/pollinations_status.json";

export interface PollinationsStatus {
  images_generated: number;
  image_limit: number;
  last_reset_date: string; // YYYY-MM-DD (UTC) — reinicia automaticamente às 00:00 UTC
  using_free_fallback: boolean;
  fallback_reason: string | null;
  switched_at: string | null;
  updated_at: string;
}

export function createAdminClient() {
  return createSupabaseClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY as string,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}

/**
 * Garante que todas as linhas de public.users de dias anteriores (last_message_date < hoje UTC)
 * ficam com daily_message_count = 0 e last_message_date = hoje UTC na Base de Dados.
 */
export async function resetExpiredDailyCounts(): Promise<string> {
  const supabaseAdmin = createAdminClient();
  const todayUtc = new Date().toISOString().slice(0, 10);

  await supabaseAdmin
    .from("users")
    .update({ daily_message_count: 0, last_message_date: todayUtc })
    .lt("last_message_date", todayUtc);

  return todayUtc;
}

/**
 * Devolve o total global de mensagens enviadas HOJE (UTC) por todos os utilizadores juntos,
 * após garantir o reset automático a 0 caso o dia tenha mudado às 00:00 UTC.
 */
export async function getGlobalDailyMessageCount(): Promise<number> {
  const supabaseAdmin = createAdminClient();
  const todayUtc = await resetExpiredDailyCounts();

  const { data, error } = await supabaseAdmin
    .from("users")
    .select("daily_message_count, last_message_date")
    .eq("last_message_date", todayUtc);

  if (error || !data) {
    console.error("Erro ao obter contagem diária global:", error);
    return 0;
  }

  return data.reduce((sum, u) => sum + (u.daily_message_count || 0), 0);
}

function defaultPollinationsStatus(todayUtc: string, initialCount = 0): PollinationsStatus {
  const reached = initialCount >= POLLINATIONS_DAILY_IMAGE_LIMIT;
  const now = new Date().toISOString();
  return {
    images_generated: initialCount,
    image_limit: POLLINATIONS_DAILY_IMAGE_LIMIT,
    last_reset_date: todayUtc,
    using_free_fallback: reached,
    fallback_reason: reached
      ? `Limite diário de ${POLLINATIONS_DAILY_IMAGE_LIMIT} imagens atingido — em uso: API Model Free`
      : null,
    switched_at: reached ? now : null,
    updated_at: now,
  };
}

async function savePollinationsStatus(status: PollinationsStatus): Promise<void> {
  try {
    const supabaseAdmin = createAdminClient();
    const payload = Buffer.from(JSON.stringify(status, null, 2), "utf-8");
    await supabaseAdmin.storage
      .from("chat_images")
      .upload(POLLINATIONS_STATUS_PATH, payload, {
        contentType: "application/json",
        upsert: true,
      });
  } catch (err) {
    console.error("Erro ao gravar estado Pollinations:", err);
  }
}

/**
 * Lê o estado diário da API Pollinations (em _system/pollinations_status.json).
 * Reinicia automaticamente para 0 às 00:00 UTC (tal como o contador de mensagens diárias).
 */
export async function getPollinationsStatus(): Promise<PollinationsStatus> {
  const todayUtc = new Date().toISOString().slice(0, 10);
  try {
    const supabaseAdmin = createAdminClient();
    const { data, error } = await supabaseAdmin.storage
      .from("chat_images")
      .download(POLLINATIONS_STATUS_PATH);

    if (error || !data) {
      // Se o ficheiro ainda não existe, sincroniza com as imagens já geradas pela IA hoje na BD
      const { count } = await supabaseAdmin
        .from("message_images")
        .select("id, messages!inner(role)", { count: "exact", head: true })
        .eq("messages.role", "assistant")
        .gte("created_at", `${todayUtc}T00:00:00Z`);

      const fresh = defaultPollinationsStatus(todayUtc, count || 0);
      await savePollinationsStatus(fresh);
      return fresh;
    }

    const parsed = JSON.parse(await data.text()) as Partial<PollinationsStatus>;

    // Reset automático às 00:00 UTC quando muda o dia (igual ao contador de mensagens)
    if (!parsed.last_reset_date || parsed.last_reset_date < todayUtc) {
      const resetToday = defaultPollinationsStatus(todayUtc, 0);
      await savePollinationsStatus(resetToday);
      return resetToday;
    }

    const imagesGenerated =
      typeof parsed.images_generated === "number" ? parsed.images_generated : 0;
    const imageLimit =
      typeof parsed.image_limit === "number"
        ? parsed.image_limit
        : POLLINATIONS_DAILY_IMAGE_LIMIT;

    return {
      images_generated: imagesGenerated,
      image_limit: imageLimit,
      last_reset_date: parsed.last_reset_date,
      using_free_fallback: Boolean(parsed.using_free_fallback) || imagesGenerated >= imageLimit,
      fallback_reason: parsed.fallback_reason || null,
      switched_at: parsed.switched_at || null,
      updated_at: parsed.updated_at || new Date().toISOString(),
    };
  } catch {
    return defaultPollinationsStatus(todayUtc, 0);
  }
}

/**
 * Regista +1 imagem gerada com sucesso hoje pela chave API do Pollinations (gen.pollinations.ai).
 * Se atingir o limite diário, marca automaticamente a mudança silenciosa para a API Free.
 */
export async function recordPollinationsPaidImage(): Promise<PollinationsStatus> {
  const current = await getPollinationsStatus();
  const nextCount = current.images_generated + 1;
  const reachedLimit = nextCount >= current.image_limit;
  const now = new Date().toISOString();

  const updated: PollinationsStatus = {
    ...current,
    images_generated: nextCount,
    using_free_fallback: current.using_free_fallback || reachedLimit,
    fallback_reason: reachedLimit
      ? `Limite diário de ${current.image_limit} imagens atingido — em uso: API Model Free`
      : current.fallback_reason,
    switched_at: reachedLimit && !current.switched_at ? now : current.switched_at,
    updated_at: now,
  };

  await savePollinationsStatus(updated);
  return updated;
}

/**
 * Marca que a chave Pollinations atingiu o limite real (ex: HTTP 402/403 sem saldo)
 * e registou passagem silenciosa para a API Model Free.
 */
export async function markPollinationsLimitReached(reason: string): Promise<PollinationsStatus> {
  const current = await getPollinationsStatus();
  const now = new Date().toISOString();

  const updated: PollinationsStatus = {
    ...current,
    using_free_fallback: true,
    fallback_reason: reason,
    switched_at: current.switched_at || now,
    updated_at: now,
  };

  await savePollinationsStatus(updated);
  return updated;
}

/**
 * Reinicia manualmente o contador diário e reativa a API Pollinations no Painel Admin.
 */
export async function resetPollinationsStatus(newLimit?: number): Promise<PollinationsStatus> {
  const todayUtc = new Date().toISOString().slice(0, 10);
  const updated: PollinationsStatus = {
    images_generated: 0,
    image_limit: newLimit && newLimit > 0 ? newLimit : POLLINATIONS_DAILY_IMAGE_LIMIT,
    last_reset_date: todayUtc,
    using_free_fallback: false,
    fallback_reason: null,
    switched_at: null,
    updated_at: new Date().toISOString(),
  };

  await savePollinationsStatus(updated);
  return updated;
}
