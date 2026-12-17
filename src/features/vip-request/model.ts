// Pedido de VIP (sem pagamentos online): o utilizador envia o pedido e o admin ativa ou recusa no /admin.

export const VIP_REQUEST_MESSAGE_MAX = 500;

export type VipRequestStatus = "pending" | "approved" | "rejected";
