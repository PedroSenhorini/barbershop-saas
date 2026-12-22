import { describe, expect, it } from "vitest";
import { buildBookingPush, buildNoticesPausedPush, buildPresencePush, buildWhatsAppDownPush, pickRecipients, whatsAppNeedsAttention, whenLabel } from "./push";

const TZ = "America/Sao_Paulo";
// 21/12/2026 10:00 em Brasília.
const NOW = new Date("2026-12-21T13:00:00Z").getTime();

describe("whenLabel", () => {
  it("diz 'hoje' para o mesmo dia no fuso da barbearia", () => {
    expect(whenLabel("2026-12-21T18:00:00Z", TZ, NOW)).toBe("hoje às 15:00");
  });

  it("diz 'amanhã' para o dia seguinte", () => {
    expect(whenLabel("2026-12-22T12:30:00Z", TZ, NOW)).toBe("amanhã às 09:30");
  });

  it("usa o dia da semana e a data para os outros dias", () => {
    expect(whenLabel("2026-12-24T18:00:00Z", TZ, NOW)).toBe("qui, 24/12 às 15:00");
  });

  it("respeita o fuso: 01:00 UTC ainda é o dia anterior em Brasília", () => {
    expect(whenLabel("2026-12-22T01:00:00Z", TZ, NOW)).toBe("hoje às 22:00");
  });
});

const staff = [
  { id: "dono", role: "owner" },
  { id: "b1", role: "barber" },
  { id: "b2", role: "barber" },
];

describe("pickRecipients", () => {
  it("avisa o dono e o barbeiro que ficou com o horário", () => {
    expect(pickRecipients(staff, "b1").sort()).toEqual(["b1", "dono"]);
  });

  it("não repete quando o dono é o próprio barbeiro do horário", () => {
    expect(pickRecipients(staff, "dono")).toEqual(["dono"]);
  });

  it("não avisa o outro barbeiro da casa", () => {
    expect(pickRecipients(staff, "b1")).not.toContain("b2");
  });

  it("avisa só o dono se o barbeiro não está na equipe ativa", () => {
    expect(pickRecipients(staff, "saiu")).toEqual(["dono"]);
  });
});

describe("buildBookingPush", () => {
  const push = buildBookingPush({
    customerName: "João Silva",
    serviceName: "Corte Masculino",
    whenLabel: "amanhã às 15:00",
  });

  it("monta título, corpo e destino", () => {
    expect(push.title).toBe("Novo pedido de horário");
    expect(push.body).toBe("João Silva · Corte Masculino · amanhã às 15:00");
    expect(push.url).toBe("/admin");
  });

  it("nunca coloca telefone no texto", () => {
    expect(`${push.title} ${push.body}`).not.toMatch(/\d{8,}/);
  });
});

describe("buildPresencePush", () => {
  it("avisa que o cliente confirmou, com nome, serviço e quando, sem telefone", () => {
    const push = buildPresencePush({ customerName: "João", serviceName: "Corte", whenLabel: "amanhã às 15:00" });
    expect(push.title).toBe("Cliente confirmou presença");
    expect(push.body).toBe("João · Corte · amanhã às 15:00");
    expect(push.url).toBe("/admin");
  });
});

describe("aviso de teto atingido", () => {
  it("leva o dono para a agenda, para conferir os pedidos", () => {
    const push = buildNoticesPausedPush();
    expect(push.url).toBe("/admin");
    expect(push.body).toContain("aviso de pedido recebido parou");
  });
});

describe("aviso de WhatsApp desconectado", () => {
  it("leva o dono para Ajustes", () => {
    const push = buildWhatsAppDownPush();
    expect(push.title).toBe("WhatsApp desconectado");
    expect(push.url).toBe("/admin/ajustes");
  });

  it("avisa na tela só de quem já conectou e hoje não está conectado", () => {
    expect(whatsAppNeedsAttention(null)).toBe(false);
    expect(whatsAppNeedsAttention({ status: "desconectado", connected_at: null })).toBe(false);
    expect(whatsAppNeedsAttention({ status: "conectado", connected_at: "2026-12-22T10:00:00Z" })).toBe(false);
    expect(whatsAppNeedsAttention({ status: "desconectado", connected_at: "2026-12-22T10:00:00Z" })).toBe(true);
  });
});
