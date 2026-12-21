import { describe, expect, it } from "vitest";
import { todayReminderMessage } from "./whatsapp";

const BASE = {
  customerName: "João da Silva",
  serviceName: "Corte",
  dayLabel: "terça-feira, 22 de dezembro",
  timeLabel: "15:00",
  barbershopName: "Barbearia do Zé",
  customerLink: "https://talco.vercel.app/h/tok123",
};

describe("todayReminderMessage", () => {
  it("diz que o horário é hoje, com primeiro nome, hora, serviço e barbearia", () => {
    const text = todayReminderMessage(BASE);
    expect(text).toContain("João");
    expect(text).not.toContain("da Silva");
    expect(text).toContain("hoje às 15:00");
    expect(text).toContain("Corte");
    expect(text).toContain("Barbearia do Zé");
  });

  it("não repete o dia por extenso: é hoje", () => {
    expect(todayReminderMessage(BASE)).not.toContain("22 de dezembro");
  });

  it("traz o link pessoal para avisar que não vai conseguir vir", () => {
    const text = todayReminderMessage(BASE);
    expect(text).toContain("https://talco.vercel.app/h/tok123");
    expect(text).toMatch(/cancel|avis/i);
  });

  it("sem link pede uma resposta, sem deixar a frase quebrada", () => {
    const text = todayReminderMessage({ ...BASE, customerLink: undefined });
    expect(text).not.toContain("undefined");
    expect(text).toContain("hoje às 15:00");
  });
});
