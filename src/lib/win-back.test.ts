import { describe, expect, it } from "vitest";
import type { CustomerRow } from "./customer-data";
import { callQueue, lostRevenue, monthlyValue } from "./win-back";

const NOW = new Date("2026-12-21T15:00:00Z").getTime();
const DAY = 86_400_000;

type Opts = {
  status?: CustomerRow["insight"]["status"];
  visits?: number;
  spent?: number;
  interval?: number | null;
  overdue?: number;
  contactedDaysAgo?: number | null;
};

function row(id: string, o: Opts = {}): CustomerRow {
  return {
    customer: {
      id,
      name: `Cliente ${id}`,
      phone: "43999990000",
      tags: [],
      last_contacted_at: o.contactedDaysAgo == null ? null : new Date(NOW - o.contactedDaysAgo * DAY).toISOString(),
    },
    stats: {
      customer_id: id,
      barbershop_id: "b",
      visits: o.visits ?? 4,
      first_visit_at: null,
      last_visit_at: null,
      next_appointment_at: null,
      no_shows: 0,
      total_spent: o.spent ?? 160,
    },
    insight: {
      status: o.status ?? "sumido",
      daysSinceLastVisit: 60,
      averageIntervalDays: o.interval === undefined ? 30 : o.interval,
      expectedReturnAt: null,
      daysOverdue: o.overdue ?? 10,
    },
  };
}

describe("callQueue", () => {
  it("só entra quem está sumido", () => {
    const q = callQueue([row("a"), row("b", { status: "ativo" }), row("c", { status: "novo" })], NOW);
    expect(q.map((r) => r.customer.id)).toEqual(["a"]);
  });

  it("quem foi chamado há menos de 14 dias sai da fila", () => {
    const q = callQueue([row("a", { contactedDaysAgo: 3 }), row("b", { contactedDaysAgo: 15 }), row("c", { contactedDaysAgo: 20 })], NOW);
    expect(q.map((r) => r.customer.id)).toEqual(["b", "c"]);
  });

  it("quem sumiu há menos tempo vem primeiro", () => {
    const q = callQueue([row("a", { overdue: 50 }), row("b", { overdue: 5 }), row("c", { overdue: 20 })], NOW);
    expect(q.map((r) => r.customer.id)).toEqual(["b", "c", "a"]);
  });
});

describe("monthlyValue", () => {
  it("ticket médio vezes visitas por mês: R$ 40 a cada 30 dias vale R$ 40", () => {
    expect(monthlyValue(row("a", { visits: 4, spent: 160, interval: 30 }))).toBe(40);
  });

  it("quem vinha a cada 14 dias vale mais: R$ 40 a cada 14 dias ≈ R$ 85,71", () => {
    expect(monthlyValue(row("a", { visits: 5, spent: 200, interval: 14 }))).toBeCloseTo(85.71, 2);
  });

  it("uma visita só usa o intervalo padrão de 30 dias", () => {
    expect(monthlyValue(row("a", { visits: 1, spent: 50, interval: null }))).toBe(50);
  });

  it("intervalo muito curto (visitas no mesmo dia) não passa de uma por semana", () => {
    // 1 dia viraria 30 visitas/mês; o teto é 7 dias (≈4,29/mês).
    expect(monthlyValue(row("a", { visits: 2, spent: 80, interval: 1 }))).toBeCloseTo((40 * 30) / 7, 2);
  });

  it("sem visita ou sem valor gasto não vale nada (e nunca é NaN)", () => {
    expect(monthlyValue(row("a", { visits: 0, spent: 0 }))).toBe(0);
    expect(monthlyValue({ ...row("b"), stats: null })).toBe(0);
    expect(monthlyValue(row("c", { visits: 3, spent: 0 }))).toBe(0);
  });
});

describe("lostRevenue", () => {
  it("soma o valor mensal e conta quem está na fila", () => {
    const q = callQueue([row("a", { spent: 160, visits: 4, interval: 30 }), row("b", { spent: 80, visits: 2, interval: 30 })], NOW);
    expect(lostRevenue(q)).toEqual({ count: 2, perMonth: 80 });
  });

  it("fila vazia dá zero", () => {
    expect(lostRevenue([])).toEqual({ count: 0, perMonth: 0 });
  });
});
