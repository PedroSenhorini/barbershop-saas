/**
 * Camada 2 — fluxo do agente: webhook → conversa → IA (modelo COM ROTEIRO, sem custo) → ferramentas →
 * Supabase real. A Evolution aqui é um servidor falso que só anota os envios.
 * Escreve na barbearia de teste e SEMPRE apaga no final.
 */
import http from "node:http";
import { MockLanguageModelV4 } from "ai/test";
import { PHONE_PREFIX, cfg, checker, findShop, rest, type Row } from "./common.mts";
import { processWebhookEvent } from "../../src/lib/agent/inbound";
import { parseWebhook } from "../../src/lib/agent/webhook-payload";

process.env.EVOLUTION_API_URL = `http://localhost:${cfg.fakePort}`;
process.env.EVOLUTION_API_KEY = "chave-falsa";
process.env.AI_MODEL = "roteiro/modelo";
// Com a chave da Groq o agente chamaria a IA de verdade em vez do roteiro.
delete process.env.GROQ_API_KEY;

const t = checker();
const MARK = PHONE_PREFIX.pipeline;
const LID = "987654321000111@lid";
// Só as conversas que o teste cria (JIDs de teste): a barbearia pode ter outras de verdade.
const CONV_FILTER = `or=(remote_jid.like.${PHONE_PREFIX.pipeline.replace("119", "55119")}*,remote_jid.eq.${LID})`;

// ---------- Evolution falsa ----------
type Sent = { t: number; to: string; text: string; delay: number };
const sent: Sent[] = [];
const fake = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    res.setHeader("content-type", "application/json");
    if (req.url?.startsWith("/message/sendText/")) {
      const b = JSON.parse(body);
      sent.push({ t: Date.now(), to: b.number, text: b.text, delay: b.delay });
      return res.end(JSON.stringify({ key: { id: "FAKE-" + sent.length } }));
    }
    if (req.url?.startsWith("/instance/connectionState/")) return res.end('{"instance":{"state":"open"}}');
    res.end("{}");
  });
});
await new Promise<void>((resolve, reject) => {
  fake.once("error", reject);
  fake.listen(cfg.fakePort, resolve);
});

// ---------- modelo com roteiro ----------
const usage = () => ({ inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 1, text: 1, reasoning: undefined } });
const text = (s: string) => ({ content: [{ type: "text", text: s }], finishReason: { unified: "stop", raw: undefined }, usage: usage(), warnings: [] });
const call = (toolName: string, args: unknown) => ({
  content: [{ type: "tool-call", toolCallId: "c" + Math.random().toString(36).slice(2, 8), toolName, input: JSON.stringify(args) }],
  finishReason: { unified: "tool-calls", raw: undefined }, usage: usage(), warnings: [],
});
const todaySp = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const plusDays = (n: number) => new Date(new Date(todaySp() + "T12:00:00Z").getTime() + n * 86400e3).toISOString().slice(0, 10);
const parseOut = (o: any) => { const v = o?.value ?? o; if (typeof v === "string") { try { return JSON.parse(v); } catch { return v; } } return v; }; // eslint-disable-line @typescript-eslint/no-explicit-any

const systemPrompts: string[] = [];
function turn(prompt: any[]) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const sys = prompt.find((m) => m.role === "system");
  const system: string = typeof sys?.content === "string" ? sys.content : "";
  if (!systemPrompts.includes(system)) systemPrompts.push(system);
  let lastUser = -1;
  prompt.forEach((m, i) => { if (m.role === "user") lastUser = i; });
  const userText: string = (prompt[lastUser]?.content ?? []).map((p: any) => p.text ?? "").join(" ").toLowerCase(); // eslint-disable-line @typescript-eslint/no-explicit-any
  const results: { name: string; v: any }[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
  for (const m of prompt.slice(lastUser + 1)) if (m.role === "tool") for (const p of m.content) if (p.type === "tool-result") results.push({ name: p.toolName, v: parseOut(p.output) });
  const serviceId = /servico_id: ([0-9a-f-]{36})/.exec(system)?.[1] ?? "";
  const last = results.at(-1);
  const slotIdx = Number(/slot(\d)/.exec(userText)?.[1] ?? 0);

  if (userText.includes("falhar")) throw new Error("falha simulada da IA");
  if (userText.includes("serviços") || userText.includes("servicos")) {
    return last ? text("Temos: " + last.v.servicos.map((s: any) => `${s.nome} (R$ ${s.preco})`).join(", ")) : call("listar_servicos", {}); // eslint-disable-line @typescript-eslint/no-explicit-any
  }
  // "agendar-passado" contém "agendar": precisa vir ANTES da regra de agendar.
  if (userText.includes("agendar-passado")) return last ? text(last.v.erro ?? "agendou?!") : call("agendar", { servico_id: serviceId, inicio_iso: plusDays(-1) + "T13:00:00.000Z", nome: "Cliente Teste" });
  if (userText.includes("agendar")) {
    if (!last) return call("horarios_livres", { servico_id: serviceId, data: plusDays(1) });
    if (last.name === "horarios_livres") {
      if (last.v.erro) return text("Erro: " + last.v.erro);
      const nCalls = results.filter((r) => r.name === "horarios_livres").length;
      if (last.v.horarios.length === 0) return nCalls < 8 ? call("horarios_livres", { servico_id: serviceId, data: plusDays(nCalls + 1) }) : text("sem horários");
      return call("agendar", { servico_id: serviceId, inicio_iso: last.v.horarios[Math.min(slotIdx, last.v.horarios.length - 1)].inicio_iso, nome: "Cliente Teste" });
    }
    if (last.name === "agendar") return text(last.v.erro ? "Erro: " + last.v.erro : `Pedido registrado! ${last.v.quando}. ${last.v.link}`);
  }
  if (userText.includes("meus agendamentos")) return last ? text(`Você tem ${last.v.agendamentos.length} horário(s).`) : call("meus_agendamentos", {});
  if (userText.includes("cancelar tudo")) {
    if (!last) return call("meus_agendamentos", {});
    if (last.name === "meus_agendamentos") return last.v.agendamentos.length ? call("cancelar", { appointment_id: last.v.agendamentos[0].appointment_id }) : text("nada para cancelar");
    return text(last.v.erro ?? "Cancelado.");
  }
  const alheio = /cancelar-alheio:([0-9a-f-]{36})/.exec(userText)?.[1];
  if (alheio) return last ? text(last.v.erro ?? "CANCELOU O DE OUTRO!") : call("cancelar", { appointment_id: alheio });
  if (userText.includes("pessoa")) return last ? text("Já chamei alguém da equipe.") : call("chamar_barbeiro", { motivo: "Cliente pediu para falar com uma pessoa" });
  if (userText.includes("meu número é")) {
    const num = userText.replace(/.*meu número é/, "");
    return last ? text(last.v.erro ?? "Anotei seu número.") : call("informar_telefone", { telefone: num.trim() });
  }
  return text("Olá! Como posso ajudar?");
}
// O SDK resolve nomes de modelo (strings) por este provedor global; a versão precisa ser declarada.
(globalThis as any).AI_SDK_DEFAULT_PROVIDER = { // eslint-disable-line @typescript-eslint/no-explicit-any
  specificationVersion: "v4",
  languageModel: () => new MockLanguageModelV4({ doGenerate: async (o: any) => turn(o.prompt) as any }), // eslint-disable-line @typescript-eslint/no-explicit-any
};

// ---------- cenário ----------
const SHOP = await findShop();
const jid = (n: number) => `55119000010${String(n).padStart(2, "0")}@s.whatsapp.net`;
const phoneOf = (n: number) => `55119000010${String(n).padStart(2, "0")}`;
const localOf = (n: number) => `119000010${String(n).padStart(2, "0")}`;
let extId = 0;
function inbound(remoteJid: string, body: string, id?: string) {
  const ev = parseWebhook({
    event: "messages.upsert", instance: SHOP,
    data: { key: { remoteJid, fromMe: false, id: id ?? `EXT-${++extId}` }, pushName: "Cliente Teste", message: { conversation: body } },
  });
  return processWebhookEvent(ev, "https://app.teste");
}
const conv = async (filter: string) => (await rest(`whatsapp_conversations?select=*&barbershop_id=eq.${SHOP}&${filter}`))[0];
const msgs = (cid: string) => rest(`whatsapp_messages?select=direction,author,body,external_id&conversation_id=eq.${cid}&order=created_at`);
const toJid = (j: string) => sent.filter((s) => s.to === j.split("@")[0] || s.to === j);
const apptsOf = (n: number) => rest(`appointments?select=id,status,source,customer_name,customer_phone,public_token&barbershop_id=eq.${SHOP}&customer_phone=eq.${localOf(n)}`);

let createdConnection = false;
try {
  if ((await rest(`whatsapp_connections?select=barbershop_id&barbershop_id=eq.${SHOP}`)).length) {
    throw new Error("A barbearia de teste já tem uma conexão de WhatsApp; não vou mexer nela.");
  }
  await rest("whatsapp_connections", { method: "POST", body: JSON.stringify({ barbershop_id: SHOP, instance_name: SHOP, status: "conectado", phone: "5511900000000", agent_enabled: true }) });
  createdConnection = true;

  t.section("1) Primeira mensagem e consulta de serviços");
  await inbound(jid(1), "oi, quais serviços vocês têm?");
  let c1 = await conv(`remote_jid=eq.${jid(1)}`);
  t.check(!!c1, "conversa criada pelo webhook", `telefone=${c1?.customer_phone}`);
  t.check(c1?.customer_phone === phoneOf(1), "telefone canônico guardado (DDI + número)");
  const reply1 = toJid(jid(1)).at(-1);
  t.check(!!reply1 && /Corte/.test(reply1.text), "agente respondeu com os serviços reais do banco", reply1?.text.slice(0, 90));
  t.check(reply1?.delay !== undefined && reply1.delay >= 1500 && reply1.delay <= 6000, "'digitando…' entre 1,5 s e 6 s", `${reply1?.delay} ms`);
  t.check(sent.every((s) => s.to === phoneOf(1)), "respondeu para o número do JID do cliente");
  const sp = systemPrompts.at(-1) ?? "";
  t.check(/assistente automático/.test(sp) && /falar com uma pessoa/.test(sp), "prompt da 1ª resposta manda se apresentar como assistente automático");
  t.check(/Corte: R\$/.test(sp) && /servico_id:/.test(sp), "prompt traz serviços e ids reais da barbearia");

  t.section("2) Agendar");
  await inbound(jid(1), "quero agendar um corte amanhã");
  const a1 = await apptsOf(1);
  t.check(a1.length === 1, "agendamento gravado no banco", `${a1.length} registro(s)`);
  t.check(a1[0]?.status === "solicitado", "entra como 'solicitado' (a equipe confirma)", a1[0]?.status);
  t.check(a1[0]?.source === "whatsapp", "origem = whatsapp", a1[0]?.source);
  t.check(a1[0]?.customer_phone === localOf(1), "telefone gravado como o site grava (sem DDI)", a1[0]?.customer_phone);
  const rep2 = toJid(jid(1)).at(-1);
  t.check(!!rep2 && rep2.text.includes(`/h/${a1[0]?.public_token}`), "resposta traz o link pessoal /h/<token>");

  t.section("3) Meus agendamentos");
  await inbound(jid(1), "meus agendamentos");
  t.check(/1 horário/.test(toJid(jid(1)).at(-1)?.text ?? ""), "lista só os futuros deste telefone", toJid(jid(1)).at(-1)?.text);

  t.section("4) Segurança: outro telefone e horário passado");
  await inbound(jid(3), "quero agendar slot3");
  const other = (await apptsOf(3))[0];
  t.check(!!other, "agendamento do telefone B criado (alvo do ataque)");
  await inbound(jid(1), `cancelar-alheio:${other.id}`);
  const otherAfter = (await rest(`appointments?select=status&id=eq.${other.id}`))[0];
  t.check(otherAfter.status === "solicitado", "cancelar agendamento de OUTRO telefone foi recusado (continua ativo)", `status=${otherAfter.status}`);
  t.check(/não está no seu número/.test(toJid(jid(1)).at(-1)?.text ?? ""), "mensagem de recusa chegou ao cliente");
  await inbound(jid(1), "agendar-passado por favor");
  t.check((await apptsOf(1)).length === 1, "agendar no passado foi recusado (nenhum agendamento novo)");
  t.check(/já passou/.test(toJid(jid(1)).at(-1)?.text ?? ""), "mensagem 'já passou' chegou ao cliente");

  t.section("5) Cancelar o próprio horário");
  await inbound(jid(1), "cancelar tudo");
  t.check((await apptsOf(1))[0]?.status === "cancelado", "agendamento do próprio telefone cancelado");

  t.section("6) Passar para a equipe");
  await inbound(jid(1), "quero falar com uma pessoa");
  c1 = await conv(`remote_jid=eq.${jid(1)}`);
  t.check(c1.mode === "humano", "conversa passou para o modo humano", c1.handoff_reason);
  const before = sent.length;
  await inbound(jid(1), "alô? tem alguém aí?");
  t.check(sent.length === before, "em modo humano o agente NÃO responde mais");
  t.check((await msgs(c1.id)).some((m: Row) => m.body.includes("tem alguém aí")), "mas a mensagem do cliente foi gravada");

  t.section("7) Mensagem repetida (mesmo id da Evolution)");
  const before7 = sent.length;
  await inbound(jid(4), "oi", "REPETIDA-1");
  await inbound(jid(4), "oi", "REPETIDA-1");
  const c4 = await conv(`remote_jid=eq.${jid(4)}`);
  t.check((await msgs(c4.id)).filter((m: Row) => m.external_id === "REPETIDA-1").length === 1, "gravada uma vez só");
  t.check(sent.length - before7 === 1, "respondida uma vez só", `${sent.length - before7} envio(s)`);

  t.section("8) Rajada de mensagens e intervalo mínimo de 3 s");
  const before8 = sent.length;
  await Promise.all([inbound(jid(5), "oi"), inbound(jid(5), "quais serviços vocês têm?")]);
  t.check(sent.length - before8 === 1, "duas mensagens seguidas viram UMA resposta", `${sent.length - before8} envio(s)`);
  const c5 = await conv(`remote_jid=eq.${jid(5)}`);
  t.check((await msgs(c5.id)).filter((m: Row) => m.direction === "in").length === 2, "as duas mensagens ficaram registradas");
  const t0 = sent.at(-1)!.t;
  await inbound(jid(5), "quais serviços vocês têm?");
  const gap = sent.at(-1)!.t - t0;
  t.check(gap >= 2800, "2ª resposta esperou o intervalo mínimo", `${gap} ms depois da anterior`);

  t.section("9) Limite diário de respostas");
  const created6 = await rest("whatsapp_conversations", { method: "POST", body: JSON.stringify({ barbershop_id: SHOP, remote_jid: jid(6), customer_phone: phoneOf(6), customer_name: "Limite" }) });
  await rest("whatsapp_messages", { method: "POST", body: JSON.stringify(Array.from({ length: 30 }, (_, i) => ({ conversation_id: created6[0].id, barbershop_id: SHOP, direction: "out", author: "agente", body: "resposta " + i }))) });
  const before9 = sent.length;
  await inbound(jid(6), "oi");
  const c6 = await conv(`remote_jid=eq.${jid(6)}`);
  t.check(c6.mode === "humano" && /Limite diário/.test(c6.handoff_reason ?? ""), "passou de 30 respostas: vai para a equipe com motivo", c6.handoff_reason);
  t.check(sent.length === before9, "e o agente não respondeu");

  t.section("10) Falha da IA");
  const before10 = sent.length;
  await inbound(jid(7), "oi, vai falhar");
  const c7 = await conv(`remote_jid=eq.${jid(7)}`);
  t.check(sent.length - before10 === 1 && /um instante/.test(sent.at(-1)!.text), "mandou 'Já vou te responder, um instante'", sent.at(-1)?.text);
  t.check(c7.mode === "humano", "e passou para o modo humano", c7.handoff_reason);

  t.section("11) Áudio / imagem");
  const before11 = sent.length;
  const evMedia = parseWebhook({ event: "messages.upsert", instance: SHOP, data: { key: { remoteJid: jid(8), fromMe: false, id: "AUDIO-1" }, pushName: "Ouvinte", message: { audioMessage: { seconds: 5 } } } });
  await processWebhookEvent(evMedia, "https://app.teste");
  const c8 = await conv(`remote_jid=eq.${jid(8)}`);
  t.check(sent.length - before11 === 1 && /só consigo ler mensagens de texto/.test(sent.at(-1)!.text), "avisou que só lê texto");
  t.check(c8.mode === "humano" && c8.media_notice_sent === true, "marcou a conversa para a equipe (aviso uma vez só)");

  t.section("12) Contato @lid (número escondido)");
  const before12 = sent.length;
  await inbound(LID, "quero agendar");
  const cl = await conv(`remote_jid=eq.${encodeURIComponent(LID)}`);
  t.check(!!cl && cl.customer_phone === null, "conversa criada mesmo sem número (mensagem não descartada)");
  t.check(sent.at(-1)?.to === LID && sent.length > before12, "respondeu para o MESMO JID @lid", sent.at(-1)?.to);
  t.check(/Ainda não sei o WhatsApp/.test(sent.at(-1)?.text ?? ""), "agendar sem número é recusado pela ferramenta");
  await inbound(LID, "meu número é (11) 90000-1009");
  const cl2 = await conv(`remote_jid=eq.${encodeURIComponent(LID)}`);
  t.check(cl2.customer_phone === "5511900001009", "número informado guardado no formato canônico", cl2.customer_phone);
  await inbound(LID, "quero agendar slot1");
  const aL = await apptsOf(9);
  t.check(aL.length === 1 && aL[0].source === "whatsapp", "depois de informar o número, o agendamento funciona");
  t.check(sent.at(-1)?.to === LID, "e a resposta continua indo para o JID @lid");
} catch (e) {
  t.fail("ERRO NO TESTE: " + (e as Error).message);
} finally {
  const a = await rest(`appointments?barbershop_id=eq.${SHOP}&customer_phone=like.${MARK}*`, { method: "DELETE" }).catch(() => []);
  const cu = await rest(`customers?barbershop_id=eq.${SHOP}&phone=like.${MARK}*`, { method: "DELETE" }).catch(() => []);
  const co = await rest(`whatsapp_conversations?barbershop_id=eq.${SHOP}&${CONV_FILTER}`, { method: "DELETE" }).catch(() => []);
  if (createdConnection) await rest(`whatsapp_connections?barbershop_id=eq.${SHOP}`, { method: "DELETE" }).catch(() => []);
  const left = [
    (await rest(`appointments?select=id&barbershop_id=eq.${SHOP}&customer_phone=like.${MARK}*`)).length,
    (await rest(`customers?select=id&barbershop_id=eq.${SHOP}&phone=like.${MARK}*`)).length,
    (await rest(`whatsapp_conversations?select=id&barbershop_id=eq.${SHOP}&${CONV_FILTER}`)).length,
    createdConnection ? (await rest(`whatsapp_connections?select=barbershop_id&barbershop_id=eq.${SHOP}`)).length : 0,
  ];
  console.log(`\nlimpeza: ${a.length} agendamentos, ${cu.length} clientes, ${co.length} conversas apagados; sobraram (agend, clientes, conversas, conexão) = ${left.join(", ")}`);
  if (left.some((n) => n > 0)) t.fail("a limpeza deixou dados de teste para trás");
  fake.close();
  process.exit(t.finish());
}
