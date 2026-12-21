import type { CustomerRow } from "@/lib/customer-data";
import { DEFAULT_INTERVAL_DAYS, MAX_INTERVAL_DAYS } from "@/lib/customers";
import { msDaysAgo } from "@/lib/time";

/** Depois de chamado, o cliente sai da fila por este tempo. */
export const COOLDOWN_DAYS = 14;

/**
 * Piso do intervalo na conta de dinheiro: duas visitas no mesmo dia dariam
 * "30 visitas por mês". Nenhum cliente vale mais que uma visita por semana.
 */
const MIN_INTERVAL_DAYS = 7;

/** Quem está sumido e ainda pode ser chamado, quem sumiu há menos tempo primeiro. */
export function callQueue(rows: CustomerRow[], now: number = Date.now()): CustomerRow[] {
  const cutoff = msDaysAgo(COOLDOWN_DAYS, now);
  return (
    rows
      .filter((r) => r.insight.status === "sumido")
      .filter((r) => !r.customer.last_contacted_at || new Date(r.customer.last_contacted_at).getTime() < cutoff)
      // Quem sumiu há menos tempo volta mais quando chamado.
      .sort((a, b) => a.insight.daysOverdue - b.insight.daysOverdue)
  );
}

/**
 * Quanto este cliente costumava render por mês: ticket médio (o que gastou
 * dividido pelas visitas) vezes quantas visitas fazia em 30 dias.
 */
export function monthlyValue(row: CustomerRow): number {
  const visits = Number(row.stats?.visits) || 0;
  const spent = Number(row.stats?.total_spent) || 0;
  if (visits <= 0 || spent <= 0) return 0;
  const interval = Math.min(
    Math.max(row.insight.averageIntervalDays ?? DEFAULT_INTERVAL_DAYS, MIN_INTERVAL_DAYS),
    MAX_INTERVAL_DAYS,
  );
  return (spent / visits) * (30 / interval);
}

/** Total da fila: quantos clientes e quanto rendiam por mês. */
export function lostRevenue(queue: CustomerRow[]): { count: number; perMonth: number } {
  return { count: queue.length, perMonth: queue.reduce((sum, r) => sum + monthlyValue(r), 0) };
}
