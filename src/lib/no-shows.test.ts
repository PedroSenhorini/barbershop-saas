import { describe, expect, it } from "vitest";
import { MIN_SAMPLE, noShowStats, noShowsByMonth, reminderComparison, type NoShowRow } from "./no-shows";

function row(over: Partial<NoShowRow> = {}): NoShowRow {
  return { month: "2026-12", status: "finalizado", reminded: false, price: 40, ...over };
}

function many(n: number, over: Partial<NoShowRow> = {}) {
  return Array.from({ length: n }, () => row(over));
}

describe("noShowStats", () => {
  it("conta só atendimentos que já acabaram: finalizado e faltou", () => {
    const s = noShowStats([
      row({ status: "finalizado" }),
      row({ status: "faltou" }),
      row({ status: "confirmado" }),
      row({ status: "solicitado" }),
      row({ status: "cancelado" }),
    ]);
    expect(s.total).toBe(2);
    expect(s.missed).toBe(1);
  });

  it("taxa em porcentagem com uma casa decimal", () => {
    const s = noShowStats([...many(2, { status: "faltou" }), ...many(5)]);
    expect(s.rate).toBe(28.6);
  });

  it("sem atendimentos que acabaram, a taxa é nula, não zero", () => {
    expect(noShowStats([]).rate).toBeNull();
    expect(noShowStats([row({ status: "confirmado" })]).rate).toBeNull();
  });

  it("dinheiro perdido soma o preço do serviço de quem faltou", () => {
    const s = noShowStats([
      row({ status: "faltou", price: 40 }),
      row({ status: "faltou", price: 25.5 }),
      row({ status: "finalizado", price: 100 }),
    ]);
    expect(s.lost).toBe(65.5);
  });
});

describe("noShowsByMonth", () => {
  it("devolve um item por mês pedido, na ordem, inclusive mês vazio", () => {
    const out = noShowsByMonth(
      ["2026-10", "2026-11", "2026-12"],
      [row({ month: "2026-12", status: "faltou" }), row({ month: "2026-12" }), row({ month: "2026-10" })],
    );
    expect(out.map((m) => m.month)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(out[0].total).toBe(1);
    expect(out[1].total).toBe(0);
    expect(out[1].rate).toBeNull();
    expect(out[2].rate).toBe(50);
  });

  it("ignora linhas de meses fora da lista", () => {
    const out = noShowsByMonth(["2026-12"], [row({ month: "2026-01", status: "faltou" })]);
    expect(out[0].total).toBe(0);
  });
});

describe("reminderComparison", () => {
  it("separa quem recebeu lembrete de quem não recebeu", () => {
    const c = reminderComparison([
      ...many(MIN_SAMPLE, { reminded: true }),
      ...many(MIN_SAMPLE - 1, { reminded: false }),
      row({ reminded: false, status: "faltou" }),
    ]);
    expect(c.reminded.total).toBe(MIN_SAMPLE);
    expect(c.notReminded.total).toBe(MIN_SAMPLE);
    expect(c.notReminded.missed).toBe(1);
  });

  it("só diz que dá para comparar com amostra mínima nos dois lados", () => {
    expect(reminderComparison([...many(MIN_SAMPLE, { reminded: true }), ...many(MIN_SAMPLE)]).enough).toBe(true);
    expect(reminderComparison([...many(MIN_SAMPLE, { reminded: true }), ...many(MIN_SAMPLE - 1)]).enough).toBe(false);
    expect(reminderComparison([]).enough).toBe(false);
  });

  it("amostra mínima é 10 atendimentos por lado", () => {
    expect(MIN_SAMPLE).toBe(10);
  });
});
