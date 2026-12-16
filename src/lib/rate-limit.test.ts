import { describe, expect, it } from "vitest";
import { ipFromHeaders, rateLimitKey } from "./rate-limit";

const headersOf = (o: Record<string, string>) => ({ get: (n: string) => o[n.toLowerCase()] ?? null });

describe("ipFromHeaders", () => {
  it("prefere x-real-ip", () => {
    expect(ipFromHeaders(headersOf({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "198.51.100.1" }))).toBe("203.0.113.7");
  });

  it("usa o primeiro item de x-forwarded-for", () => {
    expect(ipFromHeaders(headersOf({ "x-forwarded-for": "198.51.100.1, 10.0.0.2, 10.0.0.3" }))).toBe("198.51.100.1");
  });

  it("devolve null sem cabeçalho de IP", () => {
    expect(ipFromHeaders(headersOf({}))).toBeNull();
    expect(ipFromHeaders(headersOf({ "x-forwarded-for": " " }))).toBeNull();
  });
});

describe("rateLimitKey", () => {
  it("não guarda o IP em claro", () => {
    expect(rateLimitKey("agendar", "203.0.113.7")).not.toContain("203.0.113.7");
  });

  it("é estável para o mesmo IP e escopo", () => {
    expect(rateLimitKey("agendar", "203.0.113.7")).toBe(rateLimitKey("agendar", "203.0.113.7"));
  });

  it("separa escopos e IPs", () => {
    expect(rateLimitKey("agendar", "203.0.113.7")).not.toBe(rateLimitKey("lista-espera", "203.0.113.7"));
    expect(rateLimitKey("agendar", "203.0.113.7")).not.toBe(rateLimitKey("agendar", "203.0.113.8"));
  });
});
