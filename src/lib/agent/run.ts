import { generateText, isStepCount, type ModelMessage } from "ai";
import { getBookableBarbers } from "@/lib/availability";
import { sendText } from "@/lib/evolution";
import { sourceLink } from "@/lib/promo-guide";
import { createAdminClient } from "@/lib/supabase/admin";
import type { WhatsAppConversation, WhatsAppMessage } from "@/lib/supabase/types";
import { dateIsoInZone, zonedDateTime } from "@/lib/time";
import {
  AI_TIMEOUT_MS,
  HISTORY_LIMIT,
  MAX_TOOL_STEPS,
  exceededDailyLimit,
  replyWaitMs,
} from "@/lib/agent/limits";
import { completeReply } from "@/lib/agent/complete-reply";
import { handOff } from "@/lib/agent/handoff";
import { AGENT_PROVIDER_OPTIONS, agentModel } from "@/lib/agent/model";
import { buildSystemPrompt } from "@/lib/agent/prompt";
import {
  countAgentRepliesSince,
  getConnection,
  getConversation,
  insertMessage,
  lastAgentReplyAt,
  latestInboundId,
  recentMessages,
} from "@/lib/agent/store";
import { createAgentTools, type AgentContext } from "@/lib/agent/tools";

/** Espera curta para juntar mensagens mandadas em sequência. */
const BURST_DEBOUNCE_MS = 1_500;
export const FALLBACK_REPLY = "Já vou te responder, um instante 🙂";
const HANDOFF_REPLY = "Vou chamar alguém da equipe pra te ajudar, já já te respondem 🙂";
export const MEDIA_REPLY =
  "Por aqui eu só consigo ler mensagens de texto 🙂 Já chamei alguém da equipe para te ajudar.";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Envia pela Evolution e grava a mensagem de saída. */
export async function sendAndRecord(
  instance: string,
  conversation: Pick<WhatsAppConversation, "id" | "barbershop_id" | "remote_jid">,
  text: string,
  author: "agente" | "barbeiro",
) {
  const sent = await sendText(instance, conversation.remote_jid, text);
  if (!sent.ok) return sent;
  await insertMessage({ conversation, direction: "out", author, body: text, externalId: sent.data.externalId });
  return sent;
}

/** Histórico no formato do modelo: cliente = user; agente e barbeiro = assistant. */
export function toModelMessages(history: WhatsAppMessage[]): ModelMessage[] {
  return history.map((m) =>
    m.direction === "in"
      ? { role: "user", content: m.body }
      : { role: "assistant", content: m.author === "barbeiro" ? `[Equipe da barbearia] ${m.body}` : m.body },
  );
}

/**
 * Responde à conversa, se ainda fizer sentido. `triggerMessageId` é a
 * mensagem recebida que disparou: se chegou outra depois (rajada), quem
 * responde é a mais nova, lendo todas no histórico.
 */
export async function replyToConversation(input: { conversationId: string; triggerMessageId: string; siteUrl: string }) {
  const first = await getConversation(input.conversationId);
  if (!first) return;

  // Junta rajadas e respeita 1 resposta a cada 3 s por conversa.
  const lastReply = await lastAgentReplyAt(first.id);
  await sleep(Math.max(BURST_DEBOUNCE_MS, replyWaitMs(lastReply, Date.now())));
  if ((await latestInboundId(first.id)) !== input.triggerMessageId) return;

  // Recarrega: o barbeiro pode ter assumido durante a espera.
  const conversation = await getConversation(first.id);
  const connection = await getConnection(first.barbershop_id);
  if (!conversation || !connection) return;
  if (conversation.mode !== "agente" || !connection.agent_enabled || connection.status !== "conectado") return;

  const admin = createAdminClient();
  const { data: shop } = await admin
    .from("barbershops")
    .select("id, name, slug, address, timezone, weekly_hours, active")
    .eq("id", conversation.barbershop_id)
    .maybeSingle().throwOnError();
  if (!shop) return;

  const now = new Date();
  const dayStart = zonedDateTime(dateIsoInZone(now, shop.timezone), "00:00", shop.timezone);
  if (exceededDailyLimit(await countAgentRepliesSince(conversation.id, dayStart))) {
    await handOff(conversation, "Limite diário de respostas do agente");
    return;
  }

  const model = agentModel();
  const handOffWithFallback = async (reason: string) => {
    await sendAndRecord(connection.instance_name, conversation, FALLBACK_REPLY, "agente");
    await handOff(conversation, reason);
  };
  if (!model) {
    console.error("[agente] nenhuma IA configurada (GROQ_API_KEY ou AI_MODEL)");
    await handOffWithFallback("IA não configurada");
    return;
  }

  const [{ data: services }, barbers, history] = await Promise.all([
    admin
      .from("services")
      .select("id, name, price, duration_minutes, description")
      .eq("barbershop_id", shop.id)
      .eq("active", true)
      .order("price").throwOnError(),
    getBookableBarbers(shop.id),
    recentMessages(conversation.id, HISTORY_LIMIT),
  ]);

  const ctx: AgentContext = {
    shop,
    services: services ?? [],
    barbers,
    conversation: { ...conversation },
    siteUrl: input.siteUrl,
    now,
    handedOff: false,
  };

  const bookingUrl = sourceLink(`${input.siteUrl}/${shop.slug}`, "whatsapp");
  const firstContact = !history.some((m) => m.author === "agente");
  let reply: string;
  try {
    const result = await generateText({
      model,
      instructions: buildSystemPrompt({
        shop,
        services: ctx.services,
        barbers,
        now,
        firstContact,
        phoneKnown: Boolean(conversation.customer_phone),
        customerName: conversation.customer_name,
        bookingUrl,
      }),
      messages: toModelMessages(history),
      tools: createAgentTools(ctx),
      stopWhen: isStepCount(MAX_TOOL_STEPS),
      providerOptions: AGENT_PROVIDER_OPTIONS,
      timeout: { totalMs: AI_TIMEOUT_MS },
      maxRetries: 1,
    });
    reply = result.text.trim();
    if (reply) {
      const used = new Set(result.steps.flatMap((s) => s.toolCalls.map((c) => c.toolName)));
      reply = completeReply({
        reply,
        shopName: shop.name,
        bookingUrl,
        firstContact,
        offeredSlots: used.has("horarios_livres"),
        booked: used.has("agendar") || used.has("remarcar"),
        sentBefore: history.filter((m) => m.direction === "out").map((m) => m.body),
      });
    }
  } catch (err) {
    console.error("[agente] falha da IA:", (err as Error).message);
    await handOffWithFallback("A IA falhou ou demorou demais");
    return;
  }

  if (!reply) {
    // A IA não escreveu nada: ou passou para a equipe (avisa o cliente), ou
    // travou (manda o "um instante" e chama alguém).
    if (ctx.handedOff) {
      await sendAndRecord(connection.instance_name, conversation, HANDOFF_REPLY, "agente");
    } else {
      await handOffWithFallback("A IA não soube responder");
    }
    return;
  }

  const sent = await sendAndRecord(connection.instance_name, conversation, reply.slice(0, 3000), "agente");
  if (!sent.ok) console.error("[agente] falha ao enviar:", sent.error);
}
