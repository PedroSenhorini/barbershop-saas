import { reminderWindow, SAME_DAY_MIN_AGE_MS, todayReminderWindow } from "@/lib/agent/limits";
import type { requireStaff } from "@/lib/auth";
import type { Appointment } from "@/lib/supabase/types";
import { maskPhone } from "@/lib/format";
import { dateIsoInZone, formatDayLong, formatTime } from "@/lib/time";
import { reminderMessage, todayReminderMessage, whatsAppLink } from "@/lib/whatsapp";

/**
 * Fila "Lembrar amanhã": agendamentos de amanhã ainda sem lembrete, para a
 * barbearia que não tem WhatsApp conectado (o lembrete automático da rota
 * /api/cron/lembretes só roda para quem tem). Mesma regra de quem entra lá:
 * solicitado ou confirmado e sem reminder_sent_at.
 */

type Supabase = Awaited<ReturnType<typeof requireStaff>>["supabase"];

export type ReminderAppt = {
  id: string;
  customer_name: string;
  customer_phone: string;
  scheduled_at: string;
  public_token: string;
  service: { name: string } | null;
  barber: { full_name: string } | null;
};

export type ReminderItem = {
  id: string;
  customerName: string;
  phoneLabel: string;
  serviceName: string;
  timeLabel: string;
  /** Link wa.me com a mensagem pronta. */
  href: string;
};

export function reminderItem(
  appt: ReminderAppt,
  shop: { name: string; timezone: string },
  siteUrl: string,
  day: ReminderDay = "tomorrow",
): ReminderItem {
  const serviceName = appt.service?.name ?? "seu atendimento";
  const timeLabel = formatTime(appt.scheduled_at, shop.timezone);
  const compose = day === "today" ? todayReminderMessage : reminderMessage;
  const message = compose({
    customerName: appt.customer_name,
    serviceName,
    dayLabel: formatDayLong(dateIsoInZone(new Date(appt.scheduled_at), shop.timezone)),
    timeLabel,
    barbershopName: shop.name,
    barberName: appt.barber?.full_name,
    customerLink: `${siteUrl}/h/${appt.public_token}`,
  });
  return {
    id: appt.id,
    customerName: appt.customer_name,
    phoneLabel: maskPhone(appt.customer_phone),
    serviceName,
    timeLabel,
    href: whatsAppLink(appt.customer_phone, message),
  };
}

export type ReminderDay = "tomorrow" | "today";

/** Coluna que marca o envio de cada lembrete. */
export const REMINDER_COLUMN = {
  tomorrow: "reminder_sent_at",
  today: "reminder_today_sent_at",
} as const;

/** Valor para gravar (ou limpar) a marca do lembrete certo, com tipo que o Supabase aceita. */
export function reminderStamp(day: ReminderDay, value: string | null): Partial<Appointment> {
  return day === "today" ? { reminder_today_sent_at: value } : { reminder_sent_at: value };
}

/** Janela de cada lembrete e, no do dia, só quem agendou há mais de 3 h (quem acabou de marcar não precisa). */
function windowFor(day: ReminderDay, timezone: string, now: number) {
  if (day === "tomorrow") {
    const { from, to } = reminderWindow(now, timezone);
    return { from: from.toISOString(), to: to.toISOString(), bookedBefore: null };
  }
  const { from, to } = todayReminderWindow(now, timezone);
  return {
    from: from.toISOString(),
    to: to.toISOString(),
    bookedBefore: new Date(now - SAME_DAY_MIN_AGE_MS).toISOString(),
  };
}

function pendingQuery(supabase: Supabase, day: ReminderDay, timezone: string, now: number, columns: string, head = false) {
  const w = windowFor(day, timezone, now);
  let q = supabase
    .from("appointments")
    .select(columns, head ? { count: "exact", head: true } : undefined)
    .in("status", ["solicitado", "confirmado"])
    .is(REMINDER_COLUMN[day], null)
    .gte("scheduled_at", w.from)
    .lt("scheduled_at", w.to);
  if (w.bookedBefore) q = q.lt("created_at", w.bookedBefore);
  return q;
}

/** Quantos agendamentos ainda precisam de lembrete (amanhã ou hoje). */
export async function countPendingReminders(supabase: Supabase, timezone: string, day: ReminderDay = "tomorrow", now = Date.now()) {
  const { count } = await pendingQuery(supabase, day, timezone, now, "id", true).throwOnError();
  return count ?? 0;
}

/** Os agendamentos que ainda precisam de lembrete, em ordem de horário. */
export async function loadPendingReminders(supabase: Supabase, timezone: string, day: ReminderDay = "tomorrow", now = Date.now()) {
  const { data } = await pendingQuery(
    supabase,
    day,
    timezone,
    now,
    "id, customer_name, customer_phone, scheduled_at, public_token, service:services(name), barber:users(full_name)",
  )
    .order("scheduled_at")
    .limit(200)
    .throwOnError();
  return (data ?? []) as unknown as ReminderAppt[];
}
