import type { Barbershop } from "@/lib/supabase/types";

/**
 * Cobrança manual: o dono do sistema registra o pagamento e o app só controla o
 * vencimento (`paid_until`). Sem relógio implícito: quem chama passa o "agora".
 */

const DAY_MS = 86_400_000;

/** Quanto cada pagamento registrado estende o acesso. */
export const BILLING_PERIOD_DAYS = 30;
/** Dias depois do vencimento antes de suspender sozinho. */
export const GRACE_DAYS = 3;
/** Faltando quantos dias o plano aparece como "vencendo". */
export const EXPIRING_DAYS = 5;

type Shop = Pick<Barbershop, "plan" | "active" | "trial_ends_at" | "paid_until">;

export type BillingStatus =
  | "suspenso"
  | "teste"
  | "teste_vencido"
  | "legado"
  | "pago"
  | "vencendo"
  | "vencido";

export const BILLING_LABEL: Record<BillingStatus, string> = {
  suspenso: "Suspensa",
  teste: "Em teste",
  teste_vencido: "Teste vencido",
  legado: "Ativa (sem vencimento)",
  pago: "Em dia",
  vencendo: "Vencendo",
  vencido: "Vencida",
};

export function billingStatus(shop: Shop, now: number = Date.now()): BillingStatus {
  if (!shop.active) return "suspenso";
  if (shop.plan === "teste") {
    if (shop.trial_ends_at && Date.parse(shop.trial_ends_at) < now) return "teste_vencido";
    return "teste";
  }
  if (!shop.paid_until) return "legado";
  const left = Date.parse(shop.paid_until) - now;
  if (left < 0) return "vencido";
  return left <= EXPIRING_DAYS * DAY_MS ? "vencendo" : "pago";
}

/**
 * Novo vencimento após um pagamento: soma ao que ainda resta (pagar adiantado
 * não perde dias), ou parte de agora se já venceu ou nunca teve.
 */
export function nextPaidUntil(
  current: string | null,
  now: number = Date.now(),
  days: number = BILLING_PERIOD_DAYS,
): string {
  const base = current ? Math.max(Date.parse(current), now) : now;
  return new Date(base + days * DAY_MS).toISOString();
}

/**
 * Ativo e vencido além da tolerância: o cron deve suspender. Vale para o plano
 * pago (conta do `paid_until`) e para o teste (conta do fim do teste). Plano
 * sem vencimento (legado) nunca é suspenso sozinho.
 */
export function shouldSuspend(shop: Shop, now: number = Date.now()): boolean {
  if (!shop.active) return false;
  const due = shop.plan === "teste" ? shop.trial_ends_at : shop.paid_until;
  if (!due) return false;
  return Date.parse(due) + GRACE_DAYS * DAY_MS < now;
}

/** Dias até o vencimento (negativo = vencido); null sem vencimento. */
export function paidDaysLeft(shop: Pick<Barbershop, "paid_until">, now: number = Date.now()): number | null {
  if (!shop.paid_until) return null;
  return Math.ceil((Date.parse(shop.paid_until) - now) / DAY_MS);
}
