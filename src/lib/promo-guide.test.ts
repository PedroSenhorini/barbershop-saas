import { describe, expect, it } from "vitest";
import { BIO_LIMIT, instagramBio, sourceLink } from "./promo-guide";

const URL_ = "https://talco.vercel.app/barbearia-do-ze";

describe("sourceLink", () => {
  it("acrescenta a origem ao link de agendamento", () => {
    expect(sourceLink(URL_, "google")).toBe("https://talco.vercel.app/barbearia-do-ze?origem=google");
    expect(sourceLink(URL_, "instagram")).toBe("https://talco.vercel.app/barbearia-do-ze?origem=instagram");
  });
});

describe("instagramBio", () => {
  it("cabe no limite de 150 caracteres do Instagram", () => {
    expect(BIO_LIMIT).toBe(150);
    expect(instagramBio("Barbearia do Zé").length).toBeLessThanOrEqual(BIO_LIMIT);
  });

  it("nome muito longo é cortado sem estourar o limite nem quebrar a frase", () => {
    const bio = instagramBio("Barbearia ".repeat(30));
    expect(bio.length).toBeLessThanOrEqual(BIO_LIMIT);
    expect(bio).toContain("Agende");
  });

  it("traz o nome e chama para o link", () => {
    const bio = instagramBio("Barbearia do Zé");
    expect(bio).toContain("Barbearia do Zé");
    expect(bio).toMatch(/link/i);
  });
});
