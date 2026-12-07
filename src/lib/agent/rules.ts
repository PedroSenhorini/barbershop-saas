import { customerCanCancel } from "@/lib/appointment-status";
import type { AppointmentStatus } from "@/lib/supabase/types";
import { addDaysIso, isValidDateIso } from "@/lib/time";
import { samePhone } from "@/lib/agent/phone";

/**
 * Validações das ferramentas do agente, puras. As mensagens vão de volta
 * para o modelo, que as explica ao cliente com as próprias palavras.
 */

/** Até quantos dias à frente o agente consulta horários (igual ao site: 21). */
export const AGENT_BOOKING_WINDOW_DAYS = 21;

export function validateSlotDate(dateIso: string, todayIso: string): string | null {
  if (!isValidDateIso(dateIso)) return "Data inválida. Use o formato AAAA-MM-DD.";
  if (dateIso < todayIso) return "Essa data já passou.";
  if (dateIso > addDaysIso(todayIso, AGENT_BOOKING_WINDOW_DAYS)) {
    return `Só dá para agendar até ${AGENT_BOOKING_WINDOW_DAYS} dias à frente.`;
  }
  return null;
}

export function validateStart(startIso: string, now: Date): string | null {
  const start = new Date(startIso);
  if (!/^\d{4}-\d{2}-\d{2}T/.test(startIso) || Number.isNaN(start.getTime())) {
    return "Horário inválido. Use um início devolvido por horarios_livres.";
  }
  if (start <= now) return "Esse horário já passou.";
  return null;
}

/**
 * Cancelar/remarcar pelo WhatsApp: só agendamento do telefone desta conversa
 * e nas mesmas regras do link do cliente (/h).
 */
export function checkCustomerChange(input: {
  appointmentPhone: string;
  conversationLocalPhone: string | null;
  status: AppointmentStatus;
  startsAt: Date;
  now: Date;
}): string | null {
  if (!input.conversationLocalPhone || !samePhone(input.appointmentPhone, input.conversationLocalPhone)) {
    return "Esse agendamento não está no seu número, então não posso mexer nele.";
  }
  if (!customerCanCancel(input.status, input.startsAt, input.now)) {
    return "Esse horário não pode mais ser alterado por aqui. Vou chamar a barbearia.";
  }
  return null;
}
