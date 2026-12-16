/**
 * Camada 1 — contrato: o cliente do app (src/lib/evolution.ts) contra a Evolution REAL.
 * Não escreve no Supabase. Instâncias de teste são apagadas no final.
 */
import { cfg, checker, sleep } from "./common.mts";
import { connect, connectedPhone, connectionState, createInstance, logout, sendText, setWebhook } from "../../src/lib/evolution";

process.env.EVOLUTION_API_URL = cfg.evoUrl;
process.env.EVOLUTION_API_KEY = cfg.evoKey;
process.env.EVOLUTION_WEBHOOK_SECRET = cfg.webhookSecret;

const A = "00000000-0000-4000-8000-0000000000aa"; // instância com QR
const B = "00000000-0000-4000-8000-0000000000bb"; // instância nunca conectada, sem QR
const SITE = "http://host.docker.internal:3100";
const t = checker();

async function raw(method: string, path: string, body?: unknown) {
  const r = await fetch(cfg.evoUrl + path, {
    method,
    headers: { apikey: cfg.evoKey, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const text = await r.text();
  let json: any = text; // eslint-disable-line @typescript-eslint/no-explicit-any
  try { json = JSON.parse(text); } catch { /* texto puro */ }
  return { status: r.status, body: json };
}

try {
  for (const i of [A, B]) await raw("DELETE", `/instance/delete/${i}`);

  t.section("Instância e webhook");
  const created = await createInstance(A, SITE);
  t.check(created.ok, "createInstance (Baileys, com webhook)", created.ok ? "" : created.error);
  const hook = await raw("GET", `/webhook/find/${A}`);
  t.check(hook.status === 200 && String(hook.body?.url).endsWith("/api/whatsapp/webhook"), "webhook gravado apontando para /api/whatsapp/webhook", String(hook.body?.url));
  t.check(JSON.stringify(hook.body).includes(cfg.webhookSecret), "header x-webhook-secret gravado no webhook (evita o 401)");
  const events: string[] = hook.body?.events ?? [];
  t.check(["MESSAGES_UPSERT", "CONNECTION_UPDATE", "QRCODE_UPDATED"].every((e) => events.includes(e)), "eventos assinados: mensagens, conexão e QR", events.join(", "));

  t.section("QR e estado");
  let qr = await connect(A);
  for (let i = 0; i < 8 && qr.ok && !qr.data.qrBase64; i++) { await sleep(2500); qr = await connect(A); }
  t.check(qr.ok && !!qr.data.qrBase64?.startsWith("data:image/png;base64,"), "connect devolve o QR como imagem em base64", qr.ok ? "" : qr.error);
  const st = await connectionState(A);
  t.check(st.ok && (st.data === "connecting" || st.data === "close"), "connectionState de instância sem leitura do QR", st.ok ? st.data : st.error);
  t.check((await connectedPhone(A)) === null, "connectedPhone sem conexão devolve null");

  t.section("Reapontar o webhook e desconectar");
  const re = await setWebhook(A, SITE);
  t.check(re.ok, "setWebhook reaponta sem erro", re.ok ? "" : re.error);
  const hook2 = await raw("GET", `/webhook/find/${A}`);
  t.check(JSON.stringify(hook2.body).includes(cfg.webhookSecret), "header continua gravado depois de reapontar");

  t.section("Envio e logout sem conexão (a Evolution recusa; o app não pode lançar nem travar)");
  await raw("POST", "/instance/create", { instanceName: B, integration: "WHATSAPP-BAILEYS", qrcode: false });
  const t0 = Date.now();
  const sent = await sendText(B, "5511999990000@s.whatsapp.net", "teste");
  t.check(!sent.ok, "sendText em instância não conectada devolve erro tratado", sent.ok ? "INESPERADO: enviou" : sent.error.slice(0, 90));
  t.check(Date.now() - t0 < 5000, "e falha rápido (não pendura)", `${Date.now() - t0} ms`);
  const out = await logout(B);
  t.check(!out.ok, "logout de instância nunca conectada é recusado (o app confere o estado antes de reclamar)");
  const stB = await connectionState(B);
  t.check(stB.ok && stB.data === "close", "e o estado real é 'close'", stB.ok ? stB.data : stB.error);
} catch (e) {
  t.fail("ERRO NO TESTE: " + (e as Error).message);
} finally {
  for (const i of [A, B]) await raw("DELETE", `/instance/delete/${i}`).catch(() => null);
  process.exit(t.finish());
}
