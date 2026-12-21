import { describe, expect, it } from "vitest";
import { buildIcs, foldLine, icsEscape } from "./ics";

const BASE = {
  uid: "abc-123@talco",
  // 22/12/2026 15:00 em Brasília = 18:00 UTC.
  startsAt: new Date("2026-12-22T18:00:00Z"),
  endsAt: new Date("2026-12-22T18:30:00Z"),
  summary: "Corte · Barbearia do Zé",
  location: "Rua das Flores, Centro",
  description: "Com Pedro",
  url: "https://talco.vercel.app/h/tok123",
  now: new Date("2026-12-21T12:00:00Z"),
};

describe("icsEscape", () => {
  it("escapa barra, ponto e vírgula, vírgula e quebra de linha", () => {
    expect(icsEscape("a\\b; c, d\ne")).toBe("a\\\\b\\; c\\, d\\ne");
  });
});

describe("foldLine", () => {
  it("linha curta não muda", () => {
    expect(foldLine("SUMMARY:Corte")).toBe("SUMMARY:Corte");
  });

  it("linha longa quebra em partes de até 75 bytes, continuação começa com espaço", () => {
    const folded = foldLine("DESCRIPTION:" + "x".repeat(200));
    const parts = folded.split("\r\n");
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(Buffer.byteLength(p)).toBeLessThanOrEqual(75);
    for (const p of parts.slice(1)) expect(p.startsWith(" ")).toBe(true);
    expect(parts.map((p, i) => (i ? p.slice(1) : p)).join("")).toBe("DESCRIPTION:" + "x".repeat(200));
  });

  it("não parte um caractere acentuado no meio", () => {
    const text = "SUMMARY:" + "ã".repeat(60); // 2 bytes cada
    const folded = foldLine(text);
    const rebuilt = folded.split("\r\n").map((p, i) => (i ? p.slice(1) : p)).join("");
    expect(rebuilt).toBe(text);
    for (const p of folded.split("\r\n")) expect(Buffer.byteLength(p)).toBeLessThanOrEqual(75);
  });
});

describe("buildIcs", () => {
  const ics = buildIcs(BASE);

  it("usa quebra de linha CRLF e fecha o calendário", () => {
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.replace(/\r\n/g, "")).not.toContain("\n");
  });

  it("traz os campos obrigatórios com horários em UTC", () => {
    expect(ics).toContain("VERSION:2.0\r\n");
    expect(ics).toContain("PRODID:-//Talco//Agenda//PT-BR\r\n");
    expect(ics).toContain("UID:abc-123@talco\r\n");
    expect(ics).toContain("DTSTAMP:20261221T120000Z\r\n");
    expect(ics).toContain("DTSTART:20261222T180000Z\r\n");
    expect(ics).toContain("DTEND:20261222T183000Z\r\n");
  });

  it("escapa o texto e inclui local, descrição e link", () => {
    expect(ics).toContain("SUMMARY:Corte · Barbearia do Zé\r\n");
    expect(ics).toContain("LOCATION:Rua das Flores\\, Centro\r\n");
    expect(ics).toContain("DESCRIPTION:Com Pedro\r\n");
    expect(ics).toContain("URL:https://talco.vercel.app/h/tok123\r\n");
  });

  it("avisa uma hora antes", () => {
    expect(ics).toContain("BEGIN:VALARM\r\n");
    expect(ics).toContain("TRIGGER:-PT1H\r\n");
    expect(ics).toContain("ACTION:DISPLAY\r\n");
  });

  it("sem local não escreve a linha LOCATION", () => {
    expect(buildIcs({ ...BASE, location: null })).not.toContain("LOCATION");
  });
});
