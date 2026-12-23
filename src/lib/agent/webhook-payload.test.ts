import { describe, expect, it } from "vitest";
import { parseWebhook } from "@/lib/agent/webhook-payload";

const SHOP = "8a3c1f0e-0000-4000-8000-000000000001";

function upsert(key: Record<string, unknown>, message: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return { event: "messages.upsert", instance: SHOP, data: { key, message, pushName: "João", ...extra } };
}

describe("parseWebhook", () => {
  it("texto recebido de um número", () => {
    const ev = parseWebhook(upsert({ remoteJid: "551187654321@s.whatsapp.net", fromMe: false, id: "ABC" }, { conversation: " Oi! " }));
    expect(ev).toEqual({
      type: "message",
      instance: SHOP,
      message: {
        externalId: "ABC",
        remoteJid: "551187654321@s.whatsapp.net",
        phone: "5511987654321", // canônico, com o 9
        pushName: "João",
        kind: "text",
        text: "Oi!",
        sentAt: null,
      },
    });
  });

  it.each([[1798038000], ["1798038000"], [{ low: 1798038000, high: 0, unsigned: true }]])(
    "horário da mensagem em qualquer formato (%o)",
    (messageTimestamp) => {
      const ev = parseWebhook(upsert({ remoteJid: "5511987654321@s.whatsapp.net", id: "T" }, { conversation: "oi" }, { messageTimestamp }));
      expect(ev.type === "message" && ev.message.sentAt).toBe(1798038000000);
    },
  );

  it("texto estendido (resposta/link) também é texto", () => {
    const ev = parseWebhook(upsert({ remoteJid: "5511987654321@s.whatsapp.net", id: "X" }, { extendedTextMessage: { text: "quero cortar" } }));
    expect(ev.type === "message" && ev.message.text).toBe("quero cortar");
  });

  it("ignora o que a própria conta enviou, grupos e status", () => {
    expect(parseWebhook(upsert({ remoteJid: "5511987654321@s.whatsapp.net", fromMe: true, id: "1" }, { conversation: "x" })).type).toBe("ignore");
    expect(parseWebhook(upsert({ remoteJid: "1203630000@g.us", id: "2" }, { conversation: "x" })).type).toBe("ignore");
    expect(parseWebhook(upsert({ remoteJid: "status@broadcast", id: "3" }, { conversation: "x" })).type).toBe("ignore");
  });

  it("@lid: guarda o JID para responder e usa o número alternativo quando vier", () => {
    const withAlt = parseWebhook(
      upsert({ remoteJid: "123456789012345@lid", remoteJidAlt: "5511987654321@s.whatsapp.net", id: "L1" }, { conversation: "oi" }),
    );
    expect(withAlt.type === "message" && withAlt.message).toMatchObject({ remoteJid: "123456789012345@lid", phone: "5511987654321" });

    const noPhone = parseWebhook(upsert({ remoteJid: "123456789012345@lid", id: "L2" }, { conversation: "oi" }));
    // Nunca descarta: segue sem número, e o agente pede.
    expect(noPhone.type === "message" && noPhone.message).toMatchObject({ remoteJid: "123456789012345@lid", phone: null });
  });

  it("áudio e imagem viram mídia (avisa e chama o barbeiro)", () => {
    const audio = parseWebhook(upsert({ remoteJid: "5511987654321@s.whatsapp.net", id: "A" }, { audioMessage: { seconds: 3 } }));
    expect(audio.type === "message" && audio.message.kind).toBe("media");
  });

  it("reação e mensagem apagada: nada a fazer", () => {
    expect(parseWebhook(upsert({ remoteJid: "5511987654321@s.whatsapp.net", id: "R" }, { reactionMessage: { text: "👍" } })).type).toBe("ignore");
  });

  it("aceita o nome do evento em maiúsculas (MESSAGES_UPSERT)", () => {
    const ev = parseWebhook({ ...upsert({ remoteJid: "5511987654321@s.whatsapp.net", id: "U" }, { conversation: "oi" }), event: "MESSAGES_UPSERT" });
    expect(ev.type).toBe("message");
  });

  it("conexão aberta traz o número conectado", () => {
    const ev = parseWebhook({ event: "connection.update", instance: SHOP, data: { state: "open", wuid: "5511912345678@s.whatsapp.net" } });
    expect(ev).toEqual({ type: "connection", instance: SHOP, state: "open", phone: "5511912345678" });
  });

  it("sem instância ou corpo estranho: ignora", () => {
    expect(parseWebhook(null).type).toBe("ignore");
    expect(parseWebhook({ event: "messages.upsert", data: {} }).type).toBe("ignore");
  });
});
