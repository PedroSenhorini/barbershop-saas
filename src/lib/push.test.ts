import { describe, expect, it } from "vitest";
import { buildBookingPush, pickRecipients } from "./push";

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
