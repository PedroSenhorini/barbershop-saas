import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { extraIncome } from "@/app/(admin)/admin/financeiro/extra-income";
import { fetchAll } from "@/lib/customer-data";
import { openDebts } from "@/lib/debts";

/** Banco fora do ar: toda consulta responde 500. */
const broken = createClient("http://banco.invalid", "chave", {
  auth: { persistSession: false },
  global: {
    fetch: async () => new Response(JSON.stringify({ message: "banco fora do ar" }), { status: 500 }),
  },
}) as unknown as Parameters<typeof openDebts>[0];

describe("falha do banco não vira zero", () => {
  it("fetchAll lança se uma página falhar, mesmo depois de outras darem certo", async () => {
    const full = Array.from({ length: 1000 }, (_, i) => i);
    await expect(
      fetchAll(async (from) => (from === 0 ? { data: full, error: null } : { data: null, error: new Error("página 2") })),
    ).rejects.toThrow("página 2");
  });

  it("entradas do financeiro e fiado lançam em vez de somar R$ 0,00", async () => {
    await expect(extraIncome(broken, "2026-12-01", "2026-12-02", "America/Sao_Paulo")).rejects.toMatchObject({
      message: "banco fora do ar",
    });
    await expect(openDebts(broken)).rejects.toMatchObject({ message: "banco fora do ar" });
  });
});
