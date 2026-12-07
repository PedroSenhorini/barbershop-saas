import { describe, expect, it } from "vitest";
import {
  canonicalPhone,
  jidKind,
  normalizePhoneWithDdi,
  phoneFromJid,
  phoneVariants,
  samePhone,
  toLocalPhone,
} from "@/lib/agent/phone";

describe("JID", () => {
  it("classifica número, @lid, grupo e status", () => {
    expect(jidKind("5511987654321@s.whatsapp.net")).toBe("pn");
    expect(jidKind("123456789012345@lid")).toBe("lid");
    expect(jidKind("120363000000000000@g.us")).toBe("group");
    expect(jidKind("status@broadcast")).toBe("broadcast");
  });

  it("tira o número do JID, inclusive com sufixo de aparelho", () => {
    expect(phoneFromJid("5511987654321@s.whatsapp.net")).toBe("5511987654321");
    expect(phoneFromJid("5511987654321:12@s.whatsapp.net")).toBe("5511987654321");
  });

  it("@lid não tem número (e não é descartado por isso)", () => {
    expect(phoneFromJid("123456789012345@lid")).toBeNull();
  });
});

describe("telefone", () => {
  it("o que o cliente digita vira DDI + número, com o 9", () => {
    expect(normalizePhoneWithDdi("(11) 98765-4321")).toBe("5511987654321");
    expect(normalizePhoneWithDdi("+55 11 8765-4321")).toBe("5511987654321");
    expect(normalizePhoneWithDdi("123")).toBeNull();
  });

  it("JID de celular sem o 9 vira o telefone local com 9 (como o site grava)", () => {
    expect(toLocalPhone("551187654321")).toBe("11987654321");
    expect(toLocalPhone("5511987654321")).toBe("11987654321");
  });

  it("fixo não ganha 9", () => {
    expect(toLocalPhone("551132654321")).toBe("1132654321");
  });

  it("forma canônica junta com e sem 9 numa conversa só", () => {
    expect(canonicalPhone("551187654321")).toBe(canonicalPhone("5511987654321"));
  });

  it("variantes e comparação toleram o 9 do celular", () => {
    expect(phoneVariants("11987654321").sort()).toEqual(["1187654321", "11987654321"].sort());
    expect(samePhone("1187654321", "11987654321")).toBe(true);
    expect(samePhone("11987654321", "11912345678")).toBe(false);
  });
});
