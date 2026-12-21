import { describe, expect, it } from "vitest";
import { billingStatus, nextPaidUntil, paidDaysLeft, shouldSuspend } from "./billing";

const NOW = Date.parse("2026-12-10T12:00:00Z");
const day = (n: number) => new Date(NOW + n * 86_400_000).toISOString();
const shop = (over: Partial<Parameters<typeof billingStatus>[0]> = {}) => ({
  plan: "duo" as const,
  active: true,
  trial_ends_at: null,
  paid_until: day(20),
  ...over,
});

describe("billingStatus", () => {
  it("suspensa tem prioridade sobre tudo", () => {
    expect(billingStatus(shop({ active: false }), NOW)).toBe("suspenso");
  });
  it("teste em andamento e vencido", () => {
    expect(billingStatus(shop({ plan: "teste", trial_ends_at: day(3), paid_until: null }), NOW)).toBe("teste");
    expect(billingStatus(shop({ plan: "teste", trial_ends_at: day(-1), paid_until: null }), NOW)).toBe("teste_vencido");
  });
  it("plano sem vencimento é legado", () => {
    expect(billingStatus(shop({ plan: "ativo", paid_until: null }), NOW)).toBe("legado");
  });
  it("em dia, vencendo e vencido", () => {
    expect(billingStatus(shop({ paid_until: day(20) }), NOW)).toBe("pago");
    expect(billingStatus(shop({ paid_until: day(4) }), NOW)).toBe("vencendo");
    expect(billingStatus(shop({ paid_until: day(-1) }), NOW)).toBe("vencido");
  });
});

describe("nextPaidUntil", () => {
  it("parte de agora quando nunca pagou ou já venceu", () => {
    expect(nextPaidUntil(null, NOW)).toBe(day(30));
    expect(nextPaidUntil(day(-10), NOW)).toBe(day(30));
  });
  it("soma ao que resta quando paga adiantado", () => {
    expect(nextPaidUntil(day(10), NOW)).toBe(day(40));
  });
});

describe("shouldSuspend", () => {
  it("respeita a tolerância de 3 dias", () => {
    expect(shouldSuspend(shop({ paid_until: day(-2) }), NOW)).toBe(false);
    expect(shouldSuspend(shop({ paid_until: day(-4) }), NOW)).toBe(true);
  });
  it("teste vencido segue a mesma tolerância de 3 dias, contada do fim do teste", () => {
    const trial = (n: number) => shop({ plan: "teste", paid_until: null, trial_ends_at: day(n) });
    expect(shouldSuspend(trial(5), NOW)).toBe(false);
    expect(shouldSuspend(trial(-2), NOW)).toBe(false);
    expect(shouldSuspend(trial(-4), NOW)).toBe(true);
  });
  it("teste sem data de fim nunca é suspenso", () => {
    expect(shouldSuspend(shop({ plan: "teste", paid_until: null, trial_ends_at: null }), NOW)).toBe(false);
  });
  it("nunca suspende legado ou quem já está suspenso", () => {
    expect(shouldSuspend(shop({ plan: "ativo", paid_until: null }), NOW)).toBe(false);
    expect(shouldSuspend(shop({ active: false, paid_until: day(-30) }), NOW)).toBe(false);
    expect(shouldSuspend(shop({ plan: "teste", active: false, paid_until: null, trial_ends_at: day(-30) }), NOW)).toBe(false);
  });
});

describe("paidDaysLeft", () => {
  it("conta dias e devolve null sem vencimento", () => {
    expect(paidDaysLeft({ paid_until: day(5) }, NOW)).toBe(5);
    expect(paidDaysLeft({ paid_until: null }, NOW)).toBeNull();
  });
});
