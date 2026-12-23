import { describe, expect, it } from "vitest";
import { completeReply } from "@/lib/agent/complete-reply";

const LINK = "https://talco.test/ze?origem=whatsapp";
const base = {
  reply: "Tenho 9h e 14h. Qual prefere?",
  shopName: "Barbearia do Zé",
  bookingUrl: LINK,
  firstContact: false,
  offeredSlots: false,
  booked: false,
  sentBefore: [] as string[],
};

describe("completeReply", () => {
  it("sem nada faltando, não mexe no texto", () => {
    expect(completeReply(base)).toBe(base.reply);
  });

  it("primeira resposta: apresenta o robô se a IA esqueceu", () => {
    expect(completeReply({ ...base, firstContact: true })).toBe(
      "Aqui é o assistente automático da Barbearia do Zé. Se preferir falar com uma pessoa, é só pedir.\n\nTenho 9h e 14h. Qual prefere?",
    );
  });

  it("não se apresenta duas vezes", () => {
    const reply = "Oi! Sou o assistente automático da barbearia.";
    expect(completeReply({ ...base, reply, firstContact: true })).toBe(reply);
  });

  it("ofereceu horários: manda o link no fim", () => {
    expect(completeReply({ ...base, offeredSlots: true })).toMatch(new RegExp(`por aqui: ${LINK.replace(/[?.]/g, "\\$&")}$`));
  });

  it("não repete o link que já foi mandado, nem o que a IA escreveu", () => {
    expect(completeReply({ ...base, offeredSlots: true, sentBefore: [`Escolha aqui: ${LINK}`] })).toBe(base.reply);
    const reply = `Escolha em ${LINK}`;
    expect(completeReply({ ...base, reply, offeredSlots: true })).toBe(reply);
  });

  it("acabou de agendar: não manda o link da agenda", () => {
    expect(completeReply({ ...base, offeredSlots: true, booked: true })).toBe(base.reply);
  });
});
