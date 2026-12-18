import { describe, expect, it } from "vitest";
import { depositRequired, depositWhatsAppMessage } from "./deposit";

const base = { depositAmount: 20, pixKey: "barbeiro@email.com", priorNoShows: 1 };

describe("depositRequired", () => {
  it("exige o valor do sinal de quem já faltou", () => {
    expect(depositRequired(base)).toBe(20);
  });

  it("não exige de quem nunca faltou", () => {
    expect(depositRequired({ ...base, priorNoShows: 0 })).toBeNull();
  });

  it("não exige com o recurso desligado", () => {
    expect(depositRequired({ ...base, depositAmount: 0 })).toBeNull();
    expect(depositRequired({ ...base, depositAmount: null })).toBeNull();
  });

  it("nunca pede sinal sem chave Pix", () => {
    expect(depositRequired({ ...base, pixKey: null })).toBeNull();
    expect(depositRequired({ ...base, pixKey: "   " })).toBeNull();
  });

  it("mantém centavos e arredonda a 2 casas", () => {
    expect(depositRequired({ ...base, depositAmount: 20.5 })).toBe(20.5);
    expect(depositRequired({ ...base, depositAmount: 12.349 })).toBe(12.35);
  });
});

describe("depositWhatsAppMessage", () => {
  it("cita o primeiro nome e o valor", () => {
    const msg = depositWhatsAppMessage({ customerName: "João Silva", amount: 20 }).replace(/\s/g, " ");
    expect(msg).toContain("João");
    expect(msg).not.toContain("Silva");
    expect(msg).toContain("R$ 20,00");
  });
});
