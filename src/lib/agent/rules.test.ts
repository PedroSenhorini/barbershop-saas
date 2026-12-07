import { describe, expect, it } from "vitest";
import { checkCustomerChange, validateSlotDate, validateStart } from "@/lib/agent/rules";

const NOW = new Date("2026-11-30T15:00:00Z");

describe("validateSlotDate", () => {
  it("aceita hoje e os próximos dias", () => {
    expect(validateSlotDate("2026-11-30", "2026-11-30")).toBeNull();
    expect(validateSlotDate("2026-12-05", "2026-11-30")).toBeNull();
  });

  it("data inválida", () => {
    expect(validateSlotDate("30/11/2026", "2026-11-30")).toMatch(/inválida/);
    expect(validateSlotDate("2026-13-01", "2026-11-30")).toMatch(/inválida/);
    expect(validateSlotDate("amanhã", "2026-11-30")).toMatch(/inválida/);
  });

  it("data que já passou", () => {
    expect(validateSlotDate("2026-11-29", "2026-11-30")).toMatch(/já passou/);
  });

  it("longe demais", () => {
    expect(validateSlotDate("2027-02-01", "2026-11-30")).toMatch(/até 21 dias/);
  });
});

describe("validateStart", () => {
  it("horário que já passou é recusado", () => {
    expect(validateStart("2026-11-30T14:00:00.000Z", NOW)).toMatch(/já passou/);
    expect(validateStart("2026-11-30T15:00:00.000Z", NOW)).toMatch(/já passou/);
  });

  it("início inválido é recusado", () => {
    expect(validateStart("amanhã às 10h", NOW)).toMatch(/inválido/);
    expect(validateStart("10:00", NOW)).toMatch(/inválido/);
  });

  it("futuro é aceito", () => {
    expect(validateStart("2026-12-01T13:00:00.000Z", NOW)).toBeNull();
  });
});

describe("checkCustomerChange (cancelar/remarcar)", () => {
  const appt = {
    appointmentPhone: "11987654321",
    status: "confirmado" as const,
    startsAt: new Date("2026-12-01T13:00:00Z"),
    now: NOW,
  };

  it("agendamento de outro telefone é recusado", () => {
    expect(checkCustomerChange({ ...appt, conversationLocalPhone: "11912345678" })).toMatch(/não está no seu número/);
  });

  it("sem telefone conhecido na conversa, também recusa", () => {
    expect(checkCustomerChange({ ...appt, conversationLocalPhone: null })).toMatch(/não está no seu número/);
  });

  it("mesmo número com ou sem o 9 é aceito", () => {
    expect(checkCustomerChange({ ...appt, conversationLocalPhone: "11987654321" })).toBeNull();
    expect(checkCustomerChange({ ...appt, appointmentPhone: "1187654321", conversationLocalPhone: "11987654321" })).toBeNull();
  });

  it("horário que já começou ou status encerrado não muda", () => {
    expect(
      checkCustomerChange({ ...appt, conversationLocalPhone: "11987654321", startsAt: new Date("2026-11-30T14:00:00Z") }),
    ).toMatch(/não pode mais/);
    expect(checkCustomerChange({ ...appt, conversationLocalPhone: "11987654321", status: "finalizado" })).toMatch(
      /não pode mais/,
    );
  });
});
