import { describe, expect, it } from "vitest";
import { completeReply, FALLBACK_REPLY, isFirstContact, MEDIA_REPLY } from "@/lib/agent/complete-reply";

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

describe("completeReply: código interno", () => {
  const id = "975a0373-7846-4ec2-9b07-2e2fd753059e";

  it("tira o código do agendamento com o parêntese em volta", () => {
    const reply = `Cancelar o corte de quinta, 24/12, às 10h (appointment_id: ${id}). Confirma?`;
    expect(completeReply({ ...base, reply })).toBe("Cancelar o corte de quinta, 24/12, às 10h. Confirma?");
  });

  it("tira também solto ou com crase, sem mexer no resto", () => {
    expect(completeReply({ ...base, reply: `Corte às 10h, ID: \`${id}\`\n\nConfirma (sim ou não)?` })).toBe(
      "Corte às 10h\n\nConfirma (sim ou não)?",
    );
  });

  it("não mexe no link do agendamento", () => {
    const reply = "Veja aqui: https://talco.test/h/d6ccc588ef6d4a128f420c7c7f267e14";
    expect(completeReply({ ...base, reply })).toBe(reply);
  });
});

describe("isFirstContact", () => {
  const cliente = { author: "cliente" as const, body: "Oi" };

  it("sem resposta do agente, ainda é o primeiro contato", () => {
    expect(isFirstContact([cliente, { author: "barbeiro", body: "Fala!" }])).toBe(true);
  });

  it("aviso pronto (falha da IA, áudio) não conta como apresentação", () => {
    expect(
      isFirstContact([cliente, { author: "agente", body: FALLBACK_REPLY }, { author: "agente", body: MEDIA_REPLY }]),
    ).toBe(true);
  });

  it("depois de uma resposta de verdade, não se apresenta de novo", () => {
    expect(isFirstContact([cliente, { author: "agente", body: "Tenho 9h e 14h." }])).toBe(false);
  });
});
