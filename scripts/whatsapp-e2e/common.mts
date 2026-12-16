/**
 * Base dos testes ponta a ponta do WhatsApp (`npm run test:whatsapp`):
 * configuração vinda do orquestrador (run.mts), acesso ao Supabase e verificações.
 * Scripts de desenvolvimento: ficam fora do build e do lint (ver eslint.config.mjs).
 */
import fs from "node:fs";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** tsx não lê o .env.local sozinho: carrega sem sobrescrever o que já está no ambiente. */
export function loadEnvLocal() {
  const file = ROOT + ".env.local";
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#") || !t.includes("=")) continue;
    const i = t.indexOf("=");
    process.env[t.slice(0, i).trim()] ??= t.slice(i + 1).trim().replace(/^["']|["']$/g, "");
  }
}
loadEnvLocal();

export const cfg = {
  /** Barbearia de TESTE onde os dados são criados e apagados. Obrigatória. */
  shopSlug: process.env.E2E_SHOP_SLUG ?? "",
  evoUrl: process.env.E2E_EVO_URL ?? "http://localhost:8080",
  evoKey: process.env.E2E_EVO_KEY ?? "",
  webhookSecret: process.env.E2E_WEBHOOK_SECRET ?? "",
  cronSecret: process.env.E2E_CRON_SECRET ?? "",
  appUrl: process.env.E2E_APP_URL ?? "http://localhost:3100",
  fakePort: Number(process.env.E2E_FAKE_PORT ?? 8081),
  /** Arquivo onde a Evolution falsa do orquestrador anota os envios (etapa HTTP). */
  sentFile: process.env.E2E_SENT_FILE ?? "",
};

/** Telefones usados só pelos testes: quem os usa limpa pelo prefixo. */
export const PHONE_PREFIX = { pipeline: "1190000100", http: "1190000200" } as const;
/** Números que o teste grava em whatsapp_connections: só uma conexão com eles pode ser apagada pela limpeza. */
export const TEST_CONNECTION_PHONES = ["5511900000000", "5511987650000"];

export type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const SB = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const headers = () => ({
  apikey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
  Authorization: "Bearer " + process.env.SUPABASE_SERVICE_ROLE_KEY!,
  "Content-Type": "application/json",
  Prefer: "return=representation",
});

/** Chamada REST ao Supabase (service role). Lança em erro de HTTP. */
export async function rest(path: string, opts: RequestInit = {}): Promise<Row[]> {
  const r = await fetch(SB() + "/rest/v1/" + path, { headers: headers(), ...opts });
  const t = await r.text();
  if (!r.ok) throw new Error(`${path} → ${r.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : [];
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function waitFor<T>(fn: () => Promise<T | null | false | undefined> | T | null | false | undefined, ms: number, every = 500) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = await fn();
    if (v) return v as T;
    await sleep(every);
  }
  return null;
}

export async function findShop(): Promise<string> {
  if (!cfg.shopSlug) throw new Error("E2E_SHOP_SLUG não definido (use o comando npm run test:whatsapp).");
  const [shop] = await rest(`barbershops?select=id&slug=eq.${encodeURIComponent(cfg.shopSlug)}`);
  if (!shop) throw new Error(`Barbearia "${cfg.shopSlug}" não encontrada.`);
  return shop.id;
}

/** Conta ✅/❌ e imprime no formato que o orquestrador resume. */
export function checker() {
  let pass = 0;
  let fail = 0;
  return {
    check(ok: boolean, label: string, detail = "") {
      if (ok) pass++;
      else fail++;
      console.log(`${ok ? "✅" : "❌"} ${label}${detail ? "  → " + detail : ""}`);
    },
    fail(label: string) {
      fail++;
      console.log("❌ " + label);
    },
    section(title: string) {
      console.log(`\n— ${title}`);
    },
    /** Imprime o resumo e devolve o código de saída. */
    finish(): number {
      console.log(`\nRESULTADO: ${pass} ok, ${fail} falha(s)`);
      return fail ? 1 : 0;
    },
  };
}
