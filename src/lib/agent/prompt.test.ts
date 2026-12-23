import { describe, expect, it } from "vitest";
import { DEFAULT_WEEKLY_HOURS } from "@/lib/hours";
import { buildSystemPrompt } from "@/lib/agent/prompt";

const input = {
  shop: { name: "Barbearia do Zé", address: "Rua A, 10", timezone: "America/Sao_Paulo", weekly_hours: DEFAULT_WEEKLY_HOURS },
  services: [{ id: "svc-1", name: "Corte", price: 40, duration_minutes: 30 }],
  barbers: [{ id: "bar-1", full_name: "Rafael Souza" }],
  // 02:30 UTC de 1/12 = 23:30 de 30/11 em São Paulo.
  now: new Date("2026-12-01T02:30:00Z"),
  firstContact: true,
  phoneKnown: true,
  customerName: "João",
  bookingUrl: "https://talco.test/barbearia-do-ze?origem=whatsapp",
};

describe("buildSystemPrompt", () => {
  const prompt = buildSystemPrompt(input);

  it("traz os dados reais da barbearia", () => {
    expect(prompt).toContain("Barbearia do Zé");
    expect(prompt).toContain("Rua A, 10");
    expect(prompt).toContain("Seg a Sex 09:00–19:00");
    expect(prompt).toContain("Corte: R$");
    expect(prompt).toContain("40,00");
    expect(prompt).toContain("servico_id: svc-1");
    expect(prompt).toContain("Rafael Souza (barbeiro_id: bar-1)");
  });

  it("data e hora no fuso da barbearia (não do servidor)", () => {
    expect(prompt).toContain("(2026-11-30), 23:30");
    expect(prompt).toContain("Amanhã é 2026-12-01");
  });

  it("regras: não inventar, confirmar antes de agendar, recusar outros assuntos", () => {
    expect(prompt).toMatch(/NUNCA invente/);
    expect(prompt).toMatch(/confirme com o cliente: serviço, dia, hora e o nome/);
    expect(prompt).toMatch(/recuse com educação/);
  });

  it("oferece o link da agenda, uma vez só", () => {
    expect(prompt).toContain("https://talco.test/barbearia-do-ze?origem=whatsapp ");
    expect(prompt).toMatch(/uma única vez na conversa/);
  });

  it("vendedor ou pesquisa: chama o barbeiro e não fala pelo dono", () => {
    const regra = prompt.split("\n").find((l) => l.startsWith("Quem oferece produto"));
    expect(regra).toMatch(/chamar_barbeiro/);
    expect(regra).toMatch(/NUNCA fale em nome do dono/);
  });

  it("na primeira resposta, se apresenta como assistente automático", () => {
    expect(prompt).toMatch(/assistente automático/);
    expect(prompt).toMatch(/falar com uma pessoa/);
    expect(buildSystemPrompt({ ...input, firstContact: false })).not.toMatch(/primeira resposta/);
  });

  it("sem telefone conhecido (@lid), pede o número antes de agendar", () => {
    expect(prompt).not.toMatch(/informar_telefone/);
    expect(buildSystemPrompt({ ...input, phoneKnown: false })).toMatch(/informar_telefone/);
  });
});
