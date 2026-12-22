import { describe, expect, it } from "vitest";
import { depthFromHistory, stepFromHistory, type BookingChoices } from "./booking-steps";

const all: BookingChoices = { service: true, date: true, slot: true };

describe("stepFromHistory", () => {
  it("entrada sem etapa gravada é a primeira tela", () => {
    expect(stepFromHistory(null, "datetime", all)).toBe("service");
    expect(stepFromHistory({ __NA: true }, "barber", all)).toBe("service");
  });

  it("volta para a etapa gravada no histórico", () => {
    expect(stepFromHistory({ bookingStep: "datetime" }, "details", all)).toBe("datetime");
    expect(stepFromHistory({ bookingStep: "barber" }, "datetime", all)).toBe("barber");
  });

  it("depois de agendar, voltar nunca reabre o formulário", () => {
    expect(stepFromHistory({ bookingStep: "details" }, "success", all)).toBe("success");
    expect(stepFromHistory(null, "success", all)).toBe("success");
  });

  it("sem as escolhas necessárias, cai na última etapa possível", () => {
    const none: BookingChoices = { service: false, date: false, slot: false };
    expect(stepFromHistory({ bookingStep: "details" }, "service", none)).toBe("service");
    expect(stepFromHistory({ bookingStep: "barber" }, "service", none)).toBe("service");
    expect(stepFromHistory({ bookingStep: "details" }, "datetime", { ...all, slot: false })).toBe("datetime");
  });

  it("ignora valor desconhecido", () => {
    expect(stepFromHistory({ bookingStep: "success" }, "service", all)).toBe("service");
    expect(stepFromHistory({ bookingStep: 3 }, "service", all)).toBe("service");
  });
});

describe("depthFromHistory", () => {
  it("lê quantas etapas foram empilhadas", () => {
    expect(depthFromHistory({ bookingDepth: 2 })).toBe(2);
    expect(depthFromHistory(null)).toBe(0);
    expect(depthFromHistory({ bookingDepth: -1 })).toBe(0);
    expect(depthFromHistory({ bookingDepth: "2" })).toBe(0);
  });
});
