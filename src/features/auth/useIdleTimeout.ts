import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/shared/api/supabaseBrowser";
import { toast } from "sonner";
import { useUserStore } from "@/entities/user/model/store";
import { useChatStore } from "@/entities/chat/model/store";

// Timestamp (ms) da última interação real do utilizador, partilhado entre abas.
export const LAST_ACTIVITY_KEY = "tickle_last_activity";
// Escrito quando uma aba termina a sessão, para que as outras abas também saiam.
export const LOGOUT_BROADCAST_KEY = "tickle_logout_at";

const ACTIVITY_WRITE_THROTTLE_MS = 5_000;
const CHECK_INTERVAL_MS = 15_000;

// localStorage pode lançar exceção (modo privado, quota, storage bloqueado)
function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* ignorar */
  }
}

function safeRemove(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignorar */
  }
}

/** Marca "agora" como última atividade (usar logo após um login bem-sucedido). */
export function touchLastActivity() {
  safeSet(LAST_ACTIVITY_KEY, String(Date.now()));
}

/** Limpa o relógio de inatividade (usar em qualquer logout). */
export function clearLastActivity() {
  safeRemove(LAST_ACTIVITY_KEY);
}

/** Limpa o relógio e avisa as outras abas abertas para também terminarem a sessão. */
export function broadcastLogout() {
  clearLastActivity();
  safeSet(LOGOUT_BROADCAST_KEY, String(Date.now()));
}

export function useIdleTimeout(timeoutMinutes: number = 30) {
  const router = useRouter();
  const routerRef = useRef(router);
  const isLoggingOutRef = useRef(false);

  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  useEffect(() => {
    const timeoutMs = timeoutMinutes * 60 * 1000;
    let lastWrite = 0;

    const performLogout = async (reason: "expired" | "broadcast") => {
      if (isLoggingOutRef.current) return;
      isLoggingOutRef.current = true;

      if (reason === "expired") {
        broadcastLogout();
      } else {
        clearLastActivity();
      }

      try {
        // Em supabase-js a sessão local é removida mesmo que o pedido de rede falhe;
        // o try/catch garante que o redirect corre sempre.
        await createClient().auth.signOut();
      } catch {
        /* ignorar: continuar com a limpeza local */
      }

      useChatStore.getState().clearChat();
      useUserStore.getState().clearUser();

      if (reason === "expired") {
        toast.error("Sessão expirada", {
          description: "Estiveste inativo durante muito tempo. Faz login novamente.",
        });
      }

      try {
        routerRef.current.replace("/login");
        routerRef.current.refresh();
      } catch {
        window.location.replace("/login");
      }
    };

    // Usa o relógio real (Date.now()), por isso funciona mesmo que os timers
    // tenham estado congelados (aba em segundo plano, PC suspenso, PWA minimizada).
    const checkExpired = (): boolean => {
      if (isLoggingOutRef.current) return true;
      const lastActivity = Number(safeGet(LAST_ACTIVITY_KEY));
      if (lastActivity > 0 && Date.now() - lastActivity >= timeoutMs) {
        void performLogout("expired");
        return true;
      }
      return false;
    };

    const handleActivity = () => {
      // ORDEM CRÍTICA: verificar primeiro. Mexer o rato ao acordar a aba
      // não pode cancelar um logout que já venceu.
      if (checkExpired()) return;

      const now = Date.now();
      if (now - lastWrite < ACTIVITY_WRITE_THROTTLE_MS) return;
      lastWrite = now;
      safeSet(LAST_ACTIVITY_KEY, String(now));
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") checkExpired();
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === LOGOUT_BROADCAST_KEY && e.newValue) {
        void performLogout("broadcast");
      }
    };

    // Ao montar: se já expirou → logout imediato; se não existe → inicializa.
    if (!checkExpired()) {
      if (!(Number(safeGet(LAST_ACTIVITY_KEY)) > 0)) touchLastActivity();
    }

    const activityEvents = ["pointerdown", "mousemove", "keydown", "scroll", "touchstart"] as const;
    activityEvents.forEach((event) =>
      window.addEventListener(event, handleActivity, { passive: true, capture: true })
    );
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", checkExpired);
    window.addEventListener("pageshow", checkExpired);
    window.addEventListener("storage", handleStorage);
    const intervalId = window.setInterval(checkExpired, CHECK_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
      activityEvents.forEach((event) =>
        window.removeEventListener(event, handleActivity, { capture: true })
      );
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", checkExpired);
      window.removeEventListener("pageshow", checkExpired);
      window.removeEventListener("storage", handleStorage);
    };
  }, [timeoutMinutes]);
}
