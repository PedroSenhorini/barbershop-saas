/**
 * `npm run test:queda` — o que acontece quando o servidor do WhatsApp cai.
 *
 * Usa uma Evolution REAL em Docker, que o próprio teste derruba e religa, e um banco de
 * mentira na memória (nunca toca o Supabase). O estado "conectado" exigiria ler um QR com
 * um celular, então só ele vem de um servidor falso.
 */
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { generateVAPIDKeys } from "web-push";

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const SHOP = "00000000-0000-4000-8000-0000000000cc";
const REAL = "http://localhost:8080";
const [DB_PORT, FAKE_PORT] = [8082, 8081];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- banco de mentira: o mínimo da API REST do Supabase ----------
const tables: Record<string, Row[]> = {
  whatsapp_connections: [],
  whatsapp_conversations: [{ id: "c1", barbershop_id: SHOP, remote_jid: "5543999990000@s.whatsapp.net", customer_phone: "5543999990000", mode: "agente" }],
  whatsapp_messages: [],
  users: [],
  barbershops: [{ id: SHOP, name: "Barbearia Teste", timezone: "America/Sao_Paulo" }],
  appointments: [{ id: "a1", barbershop_id: SHOP, customer_name: "Ana", customer_phone: "43999990000", scheduled_at: "2026-12-24T18:00:00Z", public_token: "tok", service: { name: "Corte" }, barber: { full_name: "Pedro" } }],
};
let ownerNotices = 0;
const db = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const url = new URL(req.url!, "http://x");
    const name = url.pathname.split("/").pop()!;
    if (name === "users") ownerNotices++; // só o aviso ao dono lê esta tabela
    const rows = (tables[name] ??= []);
    const match = (r: Row) => [...url.searchParams].every(([k, v]) => !v.startsWith("eq.") || String(r[k]) === v.slice(3));
    let out = rows.filter(match);
    if (req.method === "PATCH") out.forEach((r) => Object.assign(r, JSON.parse(body)));
    if (req.method === "POST") rows.push(...(out = [JSON.parse(body)].flat()));
    res.setHeader("content-type", "application/json");
    const single = req.headers.accept?.includes("pgrst.object");
    res.end(JSON.stringify(single ? (out[0] ?? null) : out));
  });
});

// ---------- servidor falso ----------
let fakeMode: "conectado" | "railway-parada" | "travado" = "conectado";
const sent: string[] = [];
const fake = http.createServer((req, res) => {
  if (fakeMode === "travado") return; // aceita e nunca responde
  res.setHeader("content-type", "application/json");
  if (fakeMode === "railway-parada") {
    res.statusCode = 404;
    return res.end('{"status":"error","code":404,"message":"Application not found","request_id":"x"}');
  }
  if (req.url!.startsWith("/instance/connectionState/")) return res.end('{"instance":{"state":"open"}}');
  if (req.url!.startsWith("/message/sendText/")) sent.push(req.url!);
  res.end('{"key":{"id":"F1"}}');
});

const vapid = generateVAPIDKeys();
const secrets = { PG_PASSWORD: crypto.randomBytes(12).toString("hex"), EVO_KEY: crypto.randomBytes(24).toString("hex") };
Object.assign(process.env, {
  ...secrets,
  NEXT_PUBLIC_SUPABASE_URL: `http://localhost:${DB_PORT}`,
  SUPABASE_SERVICE_ROLE_KEY: "chave-de-mentira",
  EVOLUTION_API_KEY: secrets.EVO_KEY,
  EVOLUTION_WEBHOOK_SECRET: "segredo-de-teste",
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: vapid.publicKey,
  VAPID_PRIVATE_KEY: vapid.privateKey,
});
const useServer = (url: string) => (process.env.EVOLUTION_API_URL = url);

const { canNotifyAutomatically, refreshConnection } = await import("../../src/lib/agent/connection-health");
const { closeConnection, openConnection, SERVER_DOWN_MESSAGE } = await import("../../src/lib/agent/connection-setup");
const { notifyBookingWhatsApp } = await import("../../src/lib/agent/booking-notify");

const file = fileURLToPath(new URL("docker-compose.yml", import.meta.url));
const docker = (...a: string[]) => spawnSync("docker", ["compose", "-p", "wa-queda", "-f", file, ...a], { encoding: "utf8", env: process.env });
let fails = 0;
let passes = 0;
const check = (ok: boolean, label: string, detail: unknown = "") => {
  if (ok) passes++;
  else fails++;
  console.log(`${ok ? "✅" : "❌"} ${label}${ok || !detail ? "" : "  → " + JSON.stringify(detail).slice(0, 300)}`);
};
const until = async (fn: () => boolean, ms: number) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (fn()) return true;
  return fn();
};
const conn = () => tables.whatsapp_connections[0];
/** O banco acha que está tudo certo: é assim que a queda pega a barbearia. */
const pretendConnected = () => {
  tables.whatsapp_connections = [{ barbershop_id: SHOP, instance_name: SHOP, status: "conectado", phone: "5543999990000", connected_at: "2026-12-22T10:00:00Z", agent_enabled: true }];
};
const serverUp = async () => {
  for (let i = 0; i < 90; i++) {
    if (await fetch(REAL).then((r) => r.ok).catch(() => false)) return;
    await sleep(1000);
  }
  throw new Error("A Evolution não subiu em 90 s.");
};

try {
  await Promise.all([new Promise<void>((r) => db.listen(DB_PORT, r)), new Promise<void>((r) => fake.listen(FAKE_PORT, r))]);
  const up = docker("up", "-d");
  if (up.status !== 0) throw new Error("Docker: " + up.stderr.slice(-300));
  await serverUp();
  useServer(REAL);

  console.log("\n— Servidor novo e vazio, barbearia que já tinha conectado (falha 3)");
  pretendConnected();
  check((await canNotifyAutomatically(SHOP)) === false && conn().status === "desconectado", "percebe que a conexão não existe mais", conn());
  const opened = await openConnection(SHOP, "http://host.docker.internal:3100");
  check("qr" in opened && !!opened.qr?.startsWith("data:image/png"), "Conectar recria a conexão e mostra o QR", opened);
  const hook = await fetch(`${REAL}/webhook/find/${SHOP}`, { headers: { apikey: secrets.EVO_KEY } }).then((r) => r.text());
  check(hook.includes("/api/whatsapp/webhook") && hook.includes("segredo-de-teste"), "e o servidor novo já avisa o nosso app", hook);
  check("qr" in (await openConnection(SHOP, "http://host.docker.internal:3100")), "Conectar de novo não dá erro");

  console.log("\n— Servidor derrubado de verdade (falha 1)");
  docker("stop", "-t", "2", "evolution");
  pretendConnected();
  await sleep(300);
  ownerNotices = 0; // zera o aviso do cenário anterior
  notifyBookingWhatsApp({ appointmentId: "a1", kind: "confirmed" });
  check(await until(() => conn().status === "desconectado", 15_000), "envio falhou: marca a queda", conn());
  await sleep(1500);
  check(ownerNotices === 1, "avisa o dono, e uma vez só", ownerNotices);
  check(conn().connected_at !== null, "guarda que foi queda, não saída de propósito");
  pretendConnected();
  check((await canNotifyAutomatically(SHOP)) === false && conn().status === "desconectado", "toque em Confirmar: percebe na hora, antes de responder", conn());
  const refused = await openConnection(SHOP, "http://x.test");
  check("error" in refused && refused.error === SERVER_DOWN_MESSAGE, "Conectar explica que é o servidor, sem mandar ler QR", refused);

  console.log("\n— Desconectar com o servidor fora (falha 2)");
  pretendConnected();
  const t0 = Date.now();
  const closed = await closeConnection(SHOP);
  check(!("error" in closed) && conn().status === "desconectado" && conn().connected_at === null, "desliga do nosso lado", closed);
  check(!conn().agent_enabled && "notice" in closed, "robô desligado e aviso na tela", closed);
  check(Date.now() - t0 < 10_000, "não deixa o barbeiro esperando", Date.now() - t0);

  console.log("\n— Outros jeitos de cair");
  useServer(`http://localhost:${FAKE_PORT}`);
  fakeMode = "railway-parada";
  pretendConnected();
  await canNotifyAutomatically(SHOP);
  check((await refreshConnection(conn() as never)).problem === "servidor", "Railway com o serviço parado (404): culpa do servidor, não do aparelho");
  fakeMode = "travado";
  pretendConnected();
  const t1 = Date.now();
  check(!(await canNotifyAutomatically(SHOP)) && Date.now() - t1 < 8000, "servidor travado: desiste em poucos segundos", Date.now() - t1);

  console.log("\n— Servidor de volta");
  fakeMode = "conectado";
  check(conn().status === "desconectado", "(estava marcado como caído)");
  notifyBookingWhatsApp({ appointmentId: "a1", kind: "confirmed" });
  check(await until(() => sent.length === 1, 10_000), "o próximo aviso já sai sozinho", sent);
  check(conn().status === "conectado", "e o painel volta para o envio automático", conn());
  await closeConnection(SHOP);
  await refreshConnection(conn() as never);
  check(conn().status === "desconectado", "quem desconectou de propósito não é religado", conn());
  docker("start", "evolution");
  await serverUp();
  useServer(REAL);
  pretendConnected();
  Object.assign(conn(), { status: "desconectado" });
  check((await refreshConnection(conn() as never)).problem === "aparelho", "servidor real voltou sem o WhatsApp ligado: aí sim pede para reconectar");
} catch (e) {
  check(false, "ERRO NO TESTE: " + (e as Error).message);
} finally {
  docker("down", "-v", "--remove-orphans");
  console.log(`\nRESULTADO: ${passes} ok, ${fails} falha(s)`);
  process.exit(fails ? 1 : 0);
}
