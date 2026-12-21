import { describe, expect, it } from "vitest";
import { reminderItem, type ReminderAppt } from "./reminder-queue";

const SHOP = { name: "Barbearia do Zé", timezone: "America/Sao_Paulo" };
const SITE = "https://talco.vercel.app";

function appt(over: Partial<ReminderAppt> = {}): ReminderAppt {
  return {
    id: "a1",
    customer_name: "João da Silva",
    customer_phone: "(43) 99999-1234",
    // 22/12/2026 15:00 em Brasília.
    scheduled_at: "2026-12-22T18:00:00Z",
    public_token: "tok123",
    service: { name: "Corte" },
    barber: { full_name: "Pedro Barbeiro" },
    ...over,
  };
}

describe("reminderItem", () => {
  it("mostra o horário no fuso da barbearia", () => {
    expect(reminderItem(appt(), SHOP, SITE).timeLabel).toBe("15:00");
  });

  it("aponta o WhatsApp para o número do cliente com o código do Brasil", () => {
    expect(reminderItem(appt(), SHOP, SITE).href.startsWith("https://wa.me/5543999991234?text=")).toBe(true);
  });

  it("a mensagem tem o primeiro nome, o serviço, o dia, a hora e o link pessoal do cliente", () => {
    const text = decodeURIComponent(reminderItem(appt(), SHOP, SITE).href.split("?text=")[1]);
    expect(text).toContain("João");
    expect(text).not.toContain("da Silva");
    expect(text).toContain("Corte");
    expect(text).toContain("22 de dezembro");
    expect(text).toContain("15:00");
    expect(text).toContain("Barbearia do Zé");
    expect(text).toContain(`${SITE}/h/tok123`);
  });

  it("sem serviço cadastrado cai num texto genérico, sem quebrar", () => {
    const item = reminderItem(appt({ service: null, barber: null }), SHOP, SITE);
    expect(decodeURIComponent(item.href)).toContain("seu atendimento");
    expect(item.serviceName).toBe("seu atendimento");
  });

  it("mostra o telefone formatado na lista", () => {
    expect(reminderItem(appt(), SHOP, SITE).phoneLabel).toBe("(43) 99999-1234");
  });

  it("no lembrete do dia a mensagem diz que é hoje e não traz o dia por extenso", () => {
    const text = decodeURIComponent(reminderItem(appt(), SHOP, SITE, "today").href.split("?text=")[1]);
    expect(text).toContain("hoje às 15:00");
    expect(text).not.toContain("22 de dezembro");
    expect(text).toContain(`${SITE}/h/tok123`);
  });
});
