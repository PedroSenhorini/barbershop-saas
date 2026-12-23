import { addDaysIso, dateIsoInZone, zonedDateTime } from "@/lib/time";

/**
 * Regras de ritmo do agente e dos lembretes, sem relógio implícito: quem chama
 * passa o "agora" (testável e sem Date.now() espalhado).
 */

/** Intervalo mínimo entre duas respostas do agente na mesma conversa. */
export const MIN_REPLY_GAP_MS = 3_000;
/** Respostas do agente por conversa por dia; passou disso, chama o barbeiro. */
export const DAILY_AGENT_LIMIT = 30;
/** Mensagens do histórico enviadas ao modelo. */
export const HISTORY_LIMIT = 20;
/** Passos de ferramenta por mensagem recebida. */
export const MAX_TOOL_STEPS = 5;
/** Tempo máximo para a IA responder. */
export const AI_TIMEOUT_MS = 25_000;
/** Intervalo mínimo entre lembretes da mesma instância (anti-bloqueio). */
export const REMINDER_GAP_MS = 8_000;

const HOUR_S = 60 * 60;
const DAY_S = 24 * HOUR_S;

/**
 * Teto do aviso automático de "recebemos seu pedido". Só ele: é o único que uma
 * pessoa sem login dispara, e com o telefone que ela quiser. Muita mensagem para
 * desconhecidos pode fazer o WhatsApp bloquear o número da barbearia.
 * Confirmar e recusar são toques da equipe e não entram nesta conta.
 *
 * Folga: uma barbearia com 3 barbeiros faz uns 60 atendimentos num sábado cheio.
 * Janela máxima de 1 dia (o banco apaga contadores mais velhos); o dia vira à
 * meia-noite UTC, 21h em Brasília.
 */
export const NOTICE_LIMITS = {
  /** Mesmo telefone na mesma barbearia: quem marca, cancela e marca de novo. */
  phoneDay: { scope: "aviso-telefone", max: 3, windowSeconds: DAY_S },
  shopHour: { scope: "aviso-barbearia-hora", max: 20, windowSeconds: HOUR_S },
  shopDay: { scope: "aviso-barbearia-dia", max: 60, windowSeconds: DAY_S },
  /** O dono fica sabendo que o teto estourou, uma vez por dia. */
  ownerAlert: { scope: "aviso-teto-dono", max: 1, windowSeconds: DAY_S },
} as const;

/** Quanto esperar antes de responder para respeitar o intervalo mínimo. */
export function replyWaitMs(lastAgentReplyAt: number | null, now: number) {
  if (lastAgentReplyAt === null) return 0;
  return Math.max(0, lastAgentReplyAt + MIN_REPLY_GAP_MS - now);
}

export function exceededDailyLimit(agentRepliesToday: number) {
  return agentRepliesToday >= DAILY_AGENT_LIMIT;
}

/** "Digitando…" proporcional ao texto: entre 1,5 s e 6 s. */
export function typingDelayMs(text: string) {
  return Math.min(6_000, Math.max(1_500, text.length * 45));
}

/** Lembrete só em horário comercial: nunca entre 21h e 8h (hora local). */
export function canSendRemindersAt(localHour: number) {
  return localHour >= 8 && localHour < 21;
}

/**
 * Janela dos lembretes: o dia de amanhã inteiro, no fuso da barbearia. Assim
 * basta uma execução por dia (limite do plano gratuito da Vercel); rodar mais
 * vezes só pega quem marcou depois, sem repetir ninguém.
 */
export function reminderWindow(now: number, timeZone: string) {
  const tomorrow = addDaysIso(dateIsoInZone(new Date(now), timeZone), 1);
  return {
    from: zonedDateTime(tomorrow, "00:00", timeZone),
    to: zonedDateTime(addDaysIso(tomorrow, 1), "00:00", timeZone),
  };
}

/** Folga mínima entre o lembrete do dia e o horário: antes disso não adianta avisar. */
export const SAME_DAY_MIN_LEAD_MS = 2 * 60 * 60 * 1000;

/** Quem agendou há menos que isso não recebe o lembrete do dia: acabou de marcar. */
export const SAME_DAY_MIN_AGE_MS = 3 * 60 * 60 * 1000;

/**
 * Janela do lembrete do dia: de daqui a 2 horas até o fim de hoje, no fuso da
 * barbearia. Quem tem horário nas próximas 2 horas fica de fora (já é tarde
 * para avisar). O Cron roda uma vez por dia, então o lembrete sai de manhã.
 */
export function todayReminderWindow(now: number, timeZone: string) {
  const today = dateIsoInZone(new Date(now), timeZone);
  return {
    from: new Date(now + SAME_DAY_MIN_LEAD_MS),
    to: zonedDateTime(addDaysIso(today, 1), "00:00", timeZone),
  };
}

/**
 * Mensagem que ficou presa enquanto o servidor estava fora. Responder "agora" o
 * que o cliente escreveu há horas confunde (o barbeiro já pode ter respondido
 * pelo celular), então ela só fica guardada em Conversas.
 */
export const STALE_MESSAGE_MS = 10 * 60_000;
export function isStaleMessage(sentAt: number | null, now: number) {
  return sentAt !== null && now - sentAt > STALE_MESSAGE_MS;
}

export type InboundKind = "text" | "media";

/**
 * O que fazer com uma mensagem recebida, já gravada (ou não, se repetida).
 * - duplicate: o mesmo external_id já tinha sido processado → nada.
 * - media: avisa uma vez que só entende texto e chama o barbeiro.
 * - agente desligado, conversa com o barbeiro ou mensagem velha → só guarda.
 */
export type InboundDecision = "ignorar" | "aviso_midia" | "so_guardar" | "responder";

export function decideInbound(input: {
  duplicate: boolean;
  kind: InboundKind;
  agentEnabled: boolean;
  mode: "agente" | "humano";
  mediaNoticeSent: boolean;
  stale: boolean;
}): InboundDecision {
  if (input.duplicate) return "ignorar";
  if (!input.agentEnabled || input.mode === "humano" || input.stale) return "so_guardar";
  if (input.kind === "media") return input.mediaNoticeSent ? "so_guardar" : "aviso_midia";
  return "responder";
}
