export type SubscriptionProvider = "none" | "stripe" | "google_play" | "manual_admin";

export interface IUser {
  id: string; // UUID from auth.users
  email: string;
  role: "user" | "admin";
  is_locked: boolean;
  message_count: number;
  daily_message_count?: number;
  last_message_date?: string;
  created_at: string;
  // V3: subscrição VIP (opcionais porque nem todas as queries selecionam estas colunas)
  is_vip?: boolean;
  vip_expires_at?: string | null; // null = VIP sem data de fim (ex.: admin)
  vip_daily_limit?: number; // limite diário individual do VIP (padrão 150)
  subscription_provider?: SubscriptionProvider;
  subscription_id?: string | null;
}

export interface INotification {
  id: string; // UUID
  user_id: string; // UUID
  content: string;
  is_read: boolean;
  created_at: string;
}

