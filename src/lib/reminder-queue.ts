import { reminderWindow } from "@/lib/agent/limits";
import type { requireStaff } from "@/lib/auth";
import { maskPhone } from "@/lib/format";
import { dateIsoInZone, formatDayLong, formatTime } from "@/lib/time";
import { reminderMessage, whatsAppLink } from "@/lib/whatsapp";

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
): ReminderItem {
  const serviceName = appt.service?.name ?? "seu atendimento";
  const timeLabel = formatTime(appt.scheduled_at, shop.timezone);
  const message = reminderMessage({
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

function tomorrowIso(timezone: string, now: number) {
  const { from, to } = reminderWindow(now, timezone);
  return { from: from.toISOString(), to: to.toISOString() };
}

/** Quantos agendamentos de amanhã ainda precisam de lembrete. */
export async function countPendingReminders(supabase: Supabase, timezone: string, now = Date.now()) {
  const { from, to } = tomorrowIso(timezone, now);
  const { count } = await supabase
    .from("appointments")
    .select("id", { count: "exact", head: true })
    .in("status", ["solicitado", "confirmado"])
    .is("reminder_sent_at", null)
    .gte("scheduled_at", from)
    .lt("scheduled_at", to)
    .throwOnError();
  return count ?? 0;
}

/** Os agendamentos de amanhã que ainda precisam de lembrete, em ordem de horário. */
export async function loadPendingReminders(supabase: Supabase, timezone: string, now = Date.now()) {
  const { from, to } = tomorrowIso(timezone, now);
  const { data } = await supabase
    .from("appointments")
    .select("id, customer_name, customer_phone, scheduled_at, public_token, service:services(name), barber:users(full_name)")
    .in("status", ["solicitado", "confirmado"])
    .is("reminder_sent_at", null)
    .gte("scheduled_at", from)
    .lt("scheduled_at", to)
    .order("scheduled_at")
    .limit(200)
    .throwOnError();
  return (data ?? []) as unknown as ReminderAppt[];
}
