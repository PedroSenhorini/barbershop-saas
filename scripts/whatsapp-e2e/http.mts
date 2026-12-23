/**
 * Camada 3 — o app REAL (next start, HTTP) + a Evolution REAL + o Supabase real.
 * O orquestrador sobe o app e uma Evolution falsa (que só anota os envios do app no arquivo
 * E2E_SENT_FILE). A IA aqui roda SEM chave: o app tem de cair no plano B.
 * Escreve na barbearia de teste e SEMPRE apaga no final.
 */
import fs from "node:fs";
import { PHONE_PREFIX, cfg, checker, findShop, rest, sleep, waitFor } from "./common.mts";
import { connect, createInstance } from "../../src/lib/evolution";

// Este processo fala com a Evolution REAL, só para criar a instância.
process.env.EVOLUTION_API_URL = cfg.evoUrl;
process.env.EVOLUTION_API_KEY = cfg.evoKey;
process.env.EVOLUTION_WEBHOOK_SECRET = cfg.webhookSecret;

const t = checker();
const APP = cfg.appUrl;
const MARK = PHONE_PREFIX.http;
const REMINDER_PHONE = "11900002050";
const sentLines = (): { to: string; text: string; t: number }[] =>
  fs.readFileSync(cfg.sentFile, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const post = (body: unknown, secret: string | null = cfg.webhookSecret) =>
  fetch(APP + "/api/whatsapp/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", ...(secret ? { "x-webhook-secret": secret } : {}) },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const SHOP = await findShop();
const CONV_FILTER = `remote_jid=like.${MARK.replace("119", "55119")}*`;
const jid = (n: number) => `55119000020${String(n).padStart(2, "0")}@s.whatsapp.net`;
const upsert = (remoteJid: string, text: string, id: string, instance = SHOP) => ({
  event: "messages.upsert", instance,
  data: { key: { remoteJid, fromMe: false, id }, pushName: "Cliente HTTP", message: { conversation: text }, messageType: "conversation", messageTimestamp: Math.floor(Date.now() / 1000), instanceId: "x", source: "android" },
  destination: APP + "/api/whatsapp/webhook", date_time: new Date().toISOString(), sender: "5511900000000@s.whatsapp.net", server_url: cfg.evoUrl,
});
const conn = async () => (await rest(`whatsapp_connections?select=*&barbershop_id=eq.${SHOP}`))[0];
const conv = async (n: number) => (await rest(`whatsapp_conversations?select=*&barbershop_id=eq.${SHOP}&remote_jid=eq.${jid(n)}`))[0];
const inboundCount = async (cid: string) => (await rest(`whatsapp_messages?select=id&conversation_id=eq.${cid}&direction=eq.in`)).length;
const patchConn = (body: object) => rest(`whatsapp_connections?barbershop_id=eq.${SHOP}`, { method: "PATCH", body: JSON.stringify(body) });

let created = false;
try {
  if ((await rest(`whatsapp_connections?select=barbershop_id&barbershop_id=eq.${SHOP}`)).length) {
    throw new Error("A barbearia de teste já tem uma conexão de WhatsApp; não vou mexer nela.");
  }
  await rest("whatsapp_connections", { method: "POST", body: JSON.stringify({ barbershop_id: SHOP, instance_name: SHOP, status: "desconectado", agent_enabled: true }) });
  created = true;

  t.section("A) Autenticação do webhook (app real)");
  t.check((await post({ event: "x" }, null)).status === 401, "sem o segredo → 401");
  t.check((await post({ event: "x" }, "segredo-errado")).status === 401, "segredo errado → 401");
  t.check((await post("isso não é json")).status === 200, "corpo que não é JSON, com segredo → 200 sem quebrar");

  t.section("B) Evolution REAL → app REAL (webhook de verdade)");
  await fetch(`${cfg.evoUrl}/instance/delete/${SHOP}`, { method: "DELETE", headers: { apikey: cfg.evoKey } });
  const cr = await createInstance(SHOP, "http://host.docker.internal:3100");
  t.check(cr.ok, "instância criada na Evolution real com o webhook apontando para o app", cr.ok ? "" : cr.error);
  const qr = await connect(SHOP);
  t.check(qr.ok && !!qr.data.qrBase64, "QR gerado");
  const st = await waitFor(async () => ((await conn()).status === "aguardando_qr" ? true : null), 25_000);
  t.check(!!st, "o evento real da Evolution chegou no app e mudou o status para 'aguardando_qr' no banco", st ? "" : `status=${(await conn()).status}`);

  t.section("C) Mensagem recebida (HTTP real; IA SEM chave → plano B)");
  await patchConn({ status: "conectado", phone: "5511900000000" });
  const t0 = Date.now();
  const r1 = await post(upsert(jid(1), "oi, quero cortar o cabelo", "HTTP-MSG-1"));
  const took = Date.now() - t0;
  t.check(r1.status === 200 && (await r1.json()).ok === true, "200 {ok:true} devolvido", `${took} ms`);
  t.check(took < 1500, "resposta rápida (o trabalho pesado fica para depois, com after())", `${took} ms`);
  const fb = await waitFor(() => sentLines().find((s) => /um instante/.test(s.text)), 30_000, 700);
  t.check(!!fb, "sem chave de IA, o app mandou 'Já vou te responder, um instante' pela Evolution");
  t.check(fb?.to === "5511900002001", "enviado para o número certo", fb?.to);
  const c1 = await waitFor(async () => { const c = await conv(1); return c && c.mode === "humano" ? c : null; }, 8000);
  t.check(!!c1, "conversa ficou em modo humano com motivo", c1?.handoff_reason);
  t.check(!!c1 && (await inboundCount(c1.id)) === 1, "mensagem do cliente gravada");
  const sendsBefore = sentLines().length;
  const r2 = await post(upsert(jid(1), "oi, quero cortar o cabelo", "HTTP-MSG-1"));
  await sleep(2500);
  t.check(r2.status === 200 && !!c1 && (await inboundCount(c1.id)) === 1 && sentLines().length === sendsBefore, "mesma mensagem reenviada pela Evolution: ignorada (idempotência), sem nova resposta");

  t.section("D) Eventos que devem ser ignorados");
  const g = await (await post(upsert("120363000000@g.us", "oi grupo", "G1"))).json();
  t.check(g.ignored === "grupo", "mensagem de grupo ignorada", JSON.stringify(g));
  const rU = await post(upsert(jid(2), "oi", "U1", "99999999-9999-4999-8999-999999999999"));
  await sleep(2000);
  t.check(rU.status === 200 && !(await conv(2)), "instância desconhecida (segredo certo): nada é gravado");

  t.section("E) Eventos de conexão (payload no formato real)");
  await post({ event: "connection.update", instance: SHOP, data: { instance: SHOP, state: "open", wuid: "5511987650000@s.whatsapp.net", statusReason: 200 } });
  const open = await waitFor(async () => { const c = await conn(); return c.status === "conectado" && c.phone === "5511987650000" ? c : null; }, 8000, 400);
  t.check(!!open, "connection.update 'open' → status 'conectado' e número guardado", open?.phone);
  await post({ event: "connection.update", instance: SHOP, data: { instance: SHOP, state: "close", statusReason: 401 } });
  t.check(!!(await waitFor(async () => (await conn()).status === "desconectado", 8000, 400)), "connection.update 'close' → status 'desconectado'");
  // Sem connected_at = saiu de propósito. Numa queda, a mensagem chegando religaria a conexão.
  await patchConn({ connected_at: null });
  const before = sentLines().length;
  await post(upsert(jid(3), "alguém aí?", "D1"));
  await sleep(2500);
  t.check(!!(await conv(3)) && sentLines().length === before, "desconectado: a mensagem é guardada, mas o agente não responde");

  t.section("F) Lembretes (cron HTTP)");
  await patchConn({ status: "conectado", agent_enabled: true });
  const svc = (await rest(`services?select=id,duration_minutes&barbershop_id=eq.${SHOP}&active=eq.true&limit=1`))[0];
  const owner = (await rest(`users?select=id&barbershop_id=eq.${SHOP}&limit=1`))[0];
  const tomorrow = new Date(Date.now() - 3 * 3600e3 + 86400e3).toISOString().slice(0, 10);
  const start = new Date(`${tomorrow}T14:00:00-03:00`);
  const ap = (await rest("appointments", { method: "POST", body: JSON.stringify({ barbershop_id: SHOP, service_id: svc.id, barber_id: owner.id, customer_name: "Lembrete Teste", customer_phone: REMINDER_PHONE, scheduled_at: start.toISOString(), ends_at: new Date(start.getTime() + svc.duration_minutes * 60e3).toISOString(), status: "confirmado" }) }))[0];
  t.check((await fetch(APP + "/api/cron/lembretes")).status === 401, "cron sem Authorization → 401");
  t.check((await fetch(APP + "/api/cron/lembretes", { headers: { authorization: "Bearer errado" } })).status === 401, "cron com segredo errado → 401");
  const n0 = sentLines().length;
  const rc = await fetch(APP + "/api/cron/lembretes", { headers: { authorization: `Bearer ${cfg.cronSecret}` } });
  const jc = await rc.json();
  const rem = sentLines().slice(n0).find((s) => s.to.endsWith(REMINDER_PHONE));
  t.check(rc.status === 200 && !!rem, "cron autorizado enviou o lembrete da véspera", rem ? undefined : JSON.stringify(jc).slice(0, 160) + " (o cron não envia entre 21h e 8h no fuso da barbearia)");
  t.check(!!rem && rem.text.includes(`/h/${ap.public_token}`), "lembrete traz o link pessoal /h/<token>");
  t.check(!!(await rest(`appointments?select=reminder_sent_at&id=eq.${ap.id}`))[0].reminder_sent_at, "reminder_sent_at preenchido");
  const n1 = sentLines().length;
  await fetch(APP + "/api/cron/lembretes", { headers: { authorization: `Bearer ${cfg.cronSecret}` } });
  t.check(sentLines().length === n1, "segunda execução do cron não repete o lembrete");
} catch (e) {
  t.fail("ERRO NO TESTE: " + (e as Error).message);
} finally {
  await fetch(`${cfg.evoUrl}/instance/delete/${SHOP}`, { method: "DELETE", headers: { apikey: cfg.evoKey } }).catch(() => null);
  const a = await rest(`appointments?barbershop_id=eq.${SHOP}&or=(customer_phone.like.${MARK}*,customer_phone.eq.${REMINDER_PHONE})`, { method: "DELETE" }).catch(() => []);
  const cu = await rest(`customers?barbershop_id=eq.${SHOP}&or=(phone.like.${MARK}*,phone.eq.${REMINDER_PHONE})`, { method: "DELETE" }).catch(() => []);
  const co = await rest(`whatsapp_conversations?barbershop_id=eq.${SHOP}&${CONV_FILTER}`, { method: "DELETE" }).catch(() => []);
  // O cron cria a conversa do lembrete a partir do telefone do cliente.
  const co2 = await rest(`whatsapp_conversations?barbershop_id=eq.${SHOP}&remote_jid=like.*${REMINDER_PHONE}*`, { method: "DELETE" }).catch(() => []);
  if (created) await rest(`whatsapp_connections?barbershop_id=eq.${SHOP}`, { method: "DELETE" }).catch(() => []);
  const left = [
    (await rest(`appointments?select=id&barbershop_id=eq.${SHOP}&or=(customer_phone.like.${MARK}*,customer_phone.eq.${REMINDER_PHONE})`)).length,
    (await rest(`customers?select=id&barbershop_id=eq.${SHOP}&or=(phone.like.${MARK}*,phone.eq.${REMINDER_PHONE})`)).length,
    (await rest(`whatsapp_conversations?select=id&barbershop_id=eq.${SHOP}&or=(${CONV_FILTER.replace("remote_jid=", "remote_jid.")},remote_jid.like.*${REMINDER_PHONE}*)`)).length,
    created ? (await rest(`whatsapp_connections?select=barbershop_id&barbershop_id=eq.${SHOP}`)).length : 0,
  ];
  console.log(`\nlimpeza: ${a.length} agendamentos, ${cu.length} clientes, ${co.length + co2.length} conversas apagados; sobraram (agend, clientes, conversas, conexão) = ${left.join(", ")}`);
  if (left.some((n) => n > 0)) t.fail("a limpeza deixou dados de teste para trás");
  process.exit(t.finish());
}
