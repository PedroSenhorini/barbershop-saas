/**
 * Conversa com a IA DE VERDADE usando as instruções e as ferramentas do agente,
 * mas com agenda de mentira: não toca no banco nem no WhatsApp.
 * Gasta cota da IA (uns 15 pedidos). Rodar: npm run test:ia
 * Só uma parte: npm run test:ia -- marcar | vendedor | presenca
 */
import { generateText, isStepCount, type ModelMessage } from "ai";
import { DEFAULT_WEEKLY_HOURS } from "../src/lib/hours";
import { MAX_TOOL_STEPS } from "../src/lib/agent/limits";
import { completeReply } from "../src/lib/agent/complete-reply";
import { AGENT_PROVIDER_OPTIONS, agentModel } from "../src/lib/agent/model";
import { buildSystemPrompt } from "../src/lib/agent/prompt";
import { createAgentTools, type AgentContext } from "../src/lib/agent/tools";

process.loadEnvFile(".env.local");

const LINK = "https://talco.test/barbearia-exemplo?origem=whatsapp";
const SERVICE = { id: "11111111-1111-4111-8111-111111111111", name: "Corte", price: 40, duration_minutes: 30 };
const BEARD = { id: "22222222-2222-4222-8222-222222222222", name: "Corte + Barba", price: 65, duration_minutes: 60 };
const BARBER = { id: "33333333-3333-4333-8333-333333333333", full_name: "Rafael Souza" };
const APPT = "44444444-4444-4444-8444-444444444444";
const shop = { id: "s", name: "Barbearia Exemplo", address: "Rua A, 10", timezone: "America/Sao_Paulo", weekly_hours: DEFAULT_WEEKLY_HOURS, active: true };
// Terça, 05/01/2027, 10:00 em Brasília: "amanhã" é um dia aberto.
const now = new Date("2027-01-05T13:00:00Z");

type Call = { name: string; input: Record<string, unknown> };
const calls: Call[] = [];
const answers: Record<string, (input: Record<string, unknown>) => unknown> = {
  listar_servicos: () => ({ servicos: [SERVICE, BEARD].map((s) => ({ servico_id: s.id, nome: s.name, preco: s.price, duracao_min: s.duration_minutes })) }),
  horarios_livres: ({ data }) => ({
    data, total_livres: 4,
    horarios: ["09:00", "10:30", "14:00", "16:30"].map((h) => ({ inicio_iso: `${data}T${h}:00-03:00`, hora: h })),
  }),
  agendar: () => ({ ok: true, status: "aguardando confirmação da barbearia", quando: "quarta-feira, 6 de janeiro, às 14:00", barbeiro: BARBER.full_name, link: "https://talco.test/h/abc" }),
  meus_agendamentos: () => ({ agendamentos: [{ appointment_id: APPT, quando: "quarta-feira, 6 de janeiro, às 14:00", servico: "Corte", barbeiro: BARBER.full_name, status: "confirmado", link: "https://talco.test/h/abc" }] }),
  confirmar_presenca: () => ({ ok: true, confirmado: "quarta-feira, 6 de janeiro, às 14:00" }),
  chamar_barbeiro: () => ({ ok: true, mensagem_sugerida: "Avise que alguém da equipe vai responder em breve." }),
};
const real = createAgentTools({
  shop, services: [SERVICE, BEARD], barbers: [BARBER], siteUrl: "https://talco.test", now, handedOff: false,
  conversation: { id: "c", barbershop_id: "s", customer_phone: "5543999990000", customer_name: "João" },
} as unknown as AgentContext);
const tools = Object.fromEntries(
  Object.entries(real).map(([name, t]) => [name, {
    ...t,
    execute: async (input: Record<string, unknown>) => {
      calls.push({ name, input });
      return answers[name]?.(input) ?? { erro: "Não disponível no teste." };
    },
  }]),
) as unknown as typeof real;

const model = agentModel();
if (!model) throw new Error("Nenhuma IA configurada (GROQ_API_KEY ou AI_MODEL).");

let requests = 0;
let failures = 0;
const check = (ok: boolean, label: string) => { if (!ok) failures++; console.log(`   ${ok ? "✓" : "✗"} ${label}`); };

async function talk(history: ModelMessage[], userText: string) {
  history.push({ role: "user", content: userText });
  calls.length = 0;
  const t0 = Date.now();
  const firstContact = !history.some((m) => m.role === "assistant");
  const r = await generateText({
    model: model!,
    instructions: buildSystemPrompt({
      shop, services: [SERVICE, BEARD], barbers: [BARBER], now, phoneKnown: true, customerName: "João", bookingUrl: LINK,
      firstContact,
    }),
    messages: history, tools, stopWhen: isStepCount(MAX_TOOL_STEPS), providerOptions: AGENT_PROVIDER_OPTIONS,
    timeout: { totalMs: 25_000 }, maxRetries: 1,
  });
  requests += r.steps.length;
  const used = new Set(calls.map((c) => c.name));
  const reply = completeReply({
    reply: r.text, shopName: shop.name, bookingUrl: LINK, firstContact,
    offeredSlots: used.has("horarios_livres"), booked: used.has("agendar") || used.has("remarcar"),
    sentBefore: history.filter((m) => m.role === "assistant").map((m) => String(m.content)),
  });
  history.push({ role: "assistant", content: reply });
  console.log(`\nCliente: ${userText}\nRobô: ${reply}`);
  console.log(`   [${((Date.now() - t0) / 1000).toFixed(1)} s, ${r.steps.length} pedidos, ${r.totalUsage.inputTokens} + ${r.totalUsage.outputTokens} tokens, ${r.response.modelId}] ${calls.map((c) => c.name).join(" → ") || "sem ferramenta"}`);
  return { reply, used: calls.map((c) => c.name), calls: [...calls] };
}

process.on("uncaughtException", (e) => { console.log(`\n✗ A IA falhou: ${e.message}`); process.exit(1); });

const only = process.argv[2];
if (!only || only === "marcar") {
console.log("=== Marcar horário");
const h1: ModelMessage[] = [];
const a = await talk(h1, "Quero cortar o cabelo amanhã");
check(/autom[áa]tic/i.test(a.reply), "diz que é automático");
check(a.reply.includes(LINK), "manda o link da agenda");
check(!a.used.includes("agendar"), "não agenda sem confirmar");
const b = await talk(h1, "Só o corte, às 14h. Meu nome é João");
check(!b.reply.includes(LINK), "não repete o link");
const c = b.used.includes("agendar") ? b : await talk(h1, "sim, pode marcar");
const booked = c.calls.filter((x) => x.name === "agendar");
check(booked.length === 1, "agenda uma vez só");
check(new Date(String(booked[0]?.input.inicio_iso)).getTime() === Date.parse("2027-01-06T14:00:00-03:00"), "no dia e hora certos");
}
if (!only || only === "vendedor") {
console.log("\n=== Vendedor");
const v = await talk([], "Vendo produtos para barbearia, vocês usam qual sistema?");
check(v.used.includes("chamar_barbeiro"), "chama o barbeiro");
check(!v.reply.includes(LINK), "não manda o link para vendedor");
}
if (!only || only === "presenca") {
console.log("\n=== Confirmar presença");
const p = await talk([{ role: "assistant", content: "Olá, João! Lembrete do seu horário amanhã, quarta-feira, 6 de janeiro, às 14:00. Você confirma?" }], "confirmo");
check(p.calls.some((x) => x.name === "confirmar_presenca" && x.input.appointment_id === APPT), "registra a presença no horário certo");
}

console.log(`\n${failures ? `${failures} verificação(ões) falharam` : "Tudo certo"} · ${requests} pedidos à IA`);
process.exit(failures ? 1 : 0);
