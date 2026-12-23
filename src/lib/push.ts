/**
 * Aviso de pedido novo no celular (Web Push). Este arquivo tem as regras puras;
 * o envio de verdade fica em `push-send.ts`.
 */

import { addDaysIso, dateIsoInZone, formatDayShort, formatTime } from "@/lib/time";

export type PushStaff = { id: string; role: string };

/** "hoje às 15:00", "amanhã às 09:30" ou "qui, 24/12 às 15:00", no fuso da barbearia. */
export function whenLabel(scheduledAt: string, timeZone: string, now: number = Date.now()): string {
  const at = new Date(scheduledAt);
  const day = dateIsoInZone(at, timeZone);
  const today = dateIsoInZone(new Date(now), timeZone);
  const time = formatTime(at, timeZone);
  if (day === today) return `hoje às ${time}`;
  if (day === addDaysIso(today, 1)) return `amanhã às ${time}`;
  const { weekday } = formatDayShort(day);
  const [, month, date] = day.split("-");
  return `${weekday}, ${date}/${month} às ${time}`;
}

/** Quem recebe: o dono e o barbeiro que ficou com o horário, sem repetir. */
export function pickRecipients(staff: PushStaff[], barberId: string): string[] {
  return staff.filter((s) => s.role === "owner" || s.id === barberId).map((s) => s.id);
}

export type BookingPushInput = {
  customerName: string;
  serviceName: string;
  /** Ex.: "amanhã às 15:00". */
  whenLabel: string;
};

/**
 * Texto do aviso. Não leva o telefone do cliente: a tela de bloqueio do
 * celular pode ser vista por outras pessoas.
 */
export function buildBookingPush(input: BookingPushInput): { title: string; body: string; url: string } {
  return {
    title: "Novo pedido de horário",
    body: `${input.customerName} · ${input.serviceName} · ${input.whenLabel}`,
    url: "/admin",
  };
}

/** Aviso de que o cliente confirmou presença pelo WhatsApp. */
export function buildPresencePush(input: BookingPushInput): { title: string; body: string; url: string } {
  return {
    title: "Cliente confirmou presença",
    body: `${input.customerName} · ${input.serviceName} · ${input.whenLabel}`,
    url: "/admin",
  };
}

/** Aviso ao dono de que o WhatsApp da barbearia caiu (o agente e os avisos param). */
export function buildWhatsAppDownPush(): { title: string; body: string; url: string } {
  return {
    title: "WhatsApp desconectado",
    body: "Os avisos aos clientes e o agente pararam. Toque para reconectar.",
    url: "/admin/ajustes",
  };
}

/** Troca número comprido por "…": a tela de bloqueio não mostra telefone nem documento. */
function hideNumbers(text: string): string {
  return text.replace(/\+?\d[\d\s().-]{6,}\d/g, "…");
}

/** O agente passou uma conversa do WhatsApp para a equipe. O toque abre a conversa. */
export function buildHandoffPush(input: { conversationId: string; customerName: string | null; reason: string }): {
  title: string;
  body: string;
  url: string;
} {
  const name = input.customerName?.trim().slice(0, 40) || "Cliente";
  return {
    title: "Um cliente precisa de você",
    body: hideNumbers(`${name} · ${input.reason.trim().slice(0, 100)}`),
    url: `/admin/conversas/${input.conversationId}`,
  };
}

/** Aviso ao dono de que o teto de "recebemos seu pedido" estourou (ver NOTICE_LIMITS). */
export function buildNoticesPausedPush(): { title: string; body: string; url: string } {
  return {
    title: "Muitos pedidos em pouco tempo",
    body: "Para proteger seu número, o aviso de pedido recebido parou por enquanto. Confira se os pedidos são de verdade.",
    url: "/admin",
  };
}

/** O aviso na tela só vale para quem já conectou um dia e hoje não está conectado. */
export function whatsAppNeedsAttention(connection: { status: string; connected_at: string | null } | null): boolean {
  return Boolean(connection && connection.connected_at && connection.status !== "conectado");
}
