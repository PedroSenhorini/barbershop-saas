import { createAdminClient } from "@/lib/supabase/admin";
import { depositRequired } from "@/lib/deposit";
import { hoursForDate } from "@/lib/hours";
import { notifyNewBooking } from "@/lib/push-send";
import { notifyBookingWhatsApp } from "@/lib/agent/booking-notify";
import { computeFreeSlots, type Slot } from "@/lib/slots";
import type { AppointmentStatus, Barbershop, Service } from "@/lib/supabase/types";
import { addDaysIso, dateIsoInZone, zonedDateTime } from "@/lib/time";

export type { Slot };

/**
 * Regra única de disponibilidade, usada pela página pública e pelo painel.
 * Roda só no servidor com a service role (appointments não tem policy pública
 * de RLS). A trava final contra corrida é a constraint appointments_no_overlap
 * do banco; esta checagem serve para mostrar só horários realmente livres.
 */

const INACTIVE_STATUSES: AppointmentStatus[] = ["cancelado", "faltou"];

/** Agendamentos futuros ativos que um mesmo telefone pode ter por barbearia. */
const MAX_FUTURE_BOOKINGS_PER_PHONE = 2;

export type BookableBarber = { id: string; full_name: string; avatar_url: string | null };

export async function getBookableBarbers(barbershopId: string) {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("users")
    .select("id, full_name, avatar_url")
    .eq("barbershop_id", barbershopId)
    .eq("active", true)
    .eq("takes_appointments", true)
    .order("created_at").throwOnError();
  return (data ?? []) as BookableBarber[];
}

export async function computeAvailability({
  barbershop,
  service,
  barberId,
  dateIso,
  includePast = false,
}: {
  barbershop: Pick<Barbershop, "id" | "timezone" | "weekly_hours">;
  service: Pick<Service, "duration_minutes">;
  barberId: string | null;
  dateIso: string;
  includePast?: boolean;
}): Promise<Slot[]> {
  const day = hoursForDate(barbershop.weekly_hours, dateIso);
  if (!day) return [];

  const allBarbers = await getBookableBarbers(barbershop.id);
  const candidates = barberId
    ? allBarbers.filter((b) => b.id === barberId)
    : allBarbers;
  if (candidates.length === 0) return [];

  const tz = barbershop.timezone;
  const dayStart = zonedDateTime(dateIso, "00:00", tz);
  const dayEnd = zonedDateTime(addDaysIso(dateIso, 1), "00:00", tz);

  const supabase = createAdminClient();
  const [{ data: existing }, { data: blocks }] = await Promise.all([
    supabase
      .from("appointments")
      .select("scheduled_at, ends_at, barber_id")
      .eq("barbershop_id", barbershop.id)
      .not("status", "in", `(${INACTIVE_STATUSES.join(",")})`)
      .lt("scheduled_at", dayEnd.toISOString())
      .gt("ends_at", dayStart.toISOString()).throwOnError(),
    supabase
      .from("time_blocks")
      .select("starts_at, ends_at, barber_id")
      .eq("barbershop_id", barbershop.id)
      .lt("starts_at", dayEnd.toISOString())
      .gt("ends_at", dayStart.toISOString()).throwOnError(),
  ]);

  // Bloqueio (folga, férias) ocupa a agenda como um agendamento. Sem
  // barbeiro, fecha a barbearia toda: vira um ocupado para cada barbeiro.
  const blockedBusy = (blocks ?? []).flatMap((b) => {
    const start = new Date(b.starts_at).getTime();
    const end = new Date(b.ends_at).getTime();
    const ids = b.barber_id ? [b.barber_id] : allBarbers.map((x) => x.id);
    return ids.map((barberId) => ({ start, end, barberId }));
  });

  return computeFreeSlots({
    dateIso,
    day,
    durationMinutes: service.duration_minutes,
    timeZone: tz,
    busy: [
      ...(existing ?? []).map((a) => ({
        start: new Date(a.scheduled_at).getTime(),
        end: new Date(a.ends_at).getTime(),
        barberId: a.barber_id,
      })),
      ...blockedBusy,
    ],
    barberIds: allBarbers.map((b) => b.id),
    barberId,
    now: Date.now(),
    includePast,
  });
}

export type BookingInput = {
  barbershopId: string;
  serviceId: string;
  barberId: string | null;
  scheduledAt: string;
  customerName: string;
  customerPhone: string;
  status: AppointmentStatus;
  /** Painel: permite lançar um encaixe num horário que já começou hoje. */
  fromPanel?: boolean;
  /** Ocorrência de uma série de horário fixo (ver lib/recurring.ts). */
  seriesId?: string;
  /** Origem do agendamento (?origem= no link público). */
  source?: string | null;
  /**
   * Remarcação: o agendamento que este substitui (cancelado logo depois) não
   * conta no limite de horários futuros por telefone.
   */
  replacingAppointmentId?: string;
};

/** Sinal exigido de quem já faltou (ver lib/deposit.ts); null = nada a pagar. */
export type BookingDeposit = { amount: number; pixKey: string };

type BookingResult =
  | { id: string; barberId: string; publicToken: string; deposit: BookingDeposit | null }
  | { error: string };

export async function bookAppointment(input: BookingInput): Promise<BookingResult> {
  // Se uma leitura falhar, não agenda: sem ela, bloqueios e o limite por
  // telefone passariam em branco.
  try {
    return await book(input);
  } catch (err) {
    console.error("[agendar] falha ao consultar o banco:", err);
    return { error: "Não foi possível consultar a agenda agora. Tente de novo." };
  }
}

async function book(input: BookingInput): Promise<BookingResult> {
  const supabase = createAdminClient();

  const [{ data: barbershop }, { data: service }] = await Promise.all([
    supabase
      .from("barbershops")
      .select("id, timezone, weekly_hours, active, deposit_amount, pix_key")
      .eq("id", input.barbershopId)
      .maybeSingle().throwOnError(),
    supabase
      .from("services")
      .select("id, duration_minutes, active, barbershop_id")
      .eq("id", input.serviceId)
      .maybeSingle().throwOnError(),
  ]);

  if (!barbershop || !service || service.barbershop_id !== barbershop.id) {
    return { error: "Barbearia ou serviço não encontrado." };
  }
  if (!input.fromPanel && (!barbershop.active || !service.active)) {
    return { error: "Esta barbearia não está aceitando agendamentos online no momento." };
  }

  // Anti-spam do site público: um robô não consegue lotar a agenda com um
  // número só. O painel (encaixe feito pelo barbeiro) não tem esse limite.
  if (!input.fromPanel) {
    let countQuery = supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("barbershop_id", barbershop.id)
      .eq("customer_phone", input.customerPhone)
      .not("status", "in", `(${INACTIVE_STATUSES.join(",")})`)
      .gt("scheduled_at", new Date().toISOString());
    if (input.replacingAppointmentId) countQuery = countQuery.neq("id", input.replacingAppointmentId);
    const { count } = await countQuery.throwOnError();
    if ((count ?? 0) >= MAX_FUTURE_BOOKINGS_PER_PHONE) {
      return {
        error:
          "Você já tem 2 horários marcados nesta barbearia. Para marcar outro, cancele um deles ou fale com a barbearia pelo WhatsApp.",
      };
    }
  }

  const scheduledAt = new Date(input.scheduledAt);
  const slots = await computeAvailability({
    barbershop,
    service,
    barberId: input.barberId,
    dateIso: dateIsoInZone(scheduledAt, barbershop.timezone),
    includePast: input.fromPanel,
  });

  const slot = slots.find((s) => s.iso === scheduledAt.toISOString());
  if (!slot) {
    return { error: "Esse horário acabou de ser ocupado. Escolha outro, por favor." };
  }

  // Sinal contra falta: só no site público e só de quem já faltou nesta barbearia.
  let deposit: BookingDeposit | null = null;
  if (!input.fromPanel && Number(barbershop.deposit_amount ?? 0) > 0 && barbershop.pix_key?.trim()) {
    const { count: noShows } = await supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("barbershop_id", barbershop.id)
      .eq("customer_phone", input.customerPhone)
      .eq("status", "faltou")
      .throwOnError();
    const amount = depositRequired({
      depositAmount: barbershop.deposit_amount,
      pixKey: barbershop.pix_key,
      priorNoShows: noShows ?? 0,
    });
    if (amount !== null) deposit = { amount, pixKey: barbershop.pix_key.trim() };
  }

  const barberId = input.barberId ?? slot.barberIds[0];
  const { data, error } = await supabase
    .from("appointments")
    .insert({
      barbershop_id: barbershop.id,
      service_id: service.id,
      barber_id: barberId,
      customer_name: input.customerName,
      customer_phone: input.customerPhone,
      scheduled_at: slot.iso,
      ends_at: new Date(
        scheduledAt.getTime() + service.duration_minutes * 60_000,
      ).toISOString(),
      status: input.status,
      series_id: input.seriesId ?? null,
      source: input.source ?? null,
      deposit_amount: deposit?.amount ?? null,
    })
    .select("id, public_token")
    .single();

  if (error) {
    // 23P01 = exclusion_violation: outra pessoa pegou o horário no mesmo instante.
    if (error.code === "23P01") {
      return { error: "Esse horário acabou de ser ocupado. Escolha outro, por favor." };
    }
    return { error: "Não foi possível salvar o agendamento. Tente novamente." };
  }

  // Avisa a equipe no celular. Só pedidos do site e do robô: quem lança um
  // encaixe no painel já sabe. Nunca falha o agendamento (ver push-send.ts).
  if (!input.fromPanel) {
    notifyNewBooking({
      barbershopId: barbershop.id,
      barberId,
      customerName: input.customerName,
      serviceId: service.id,
      scheduledAt: slot.iso,
      timezone: barbershop.timezone,
    });
  }

  // Avisa o cliente pelo WhatsApp da barbearia (se conectado). O agente já
  // conversa por lá e quem lança no painel está com o cliente: ficam de fora.
  if (!input.fromPanel && input.source !== "whatsapp" && input.status === "solicitado") {
    notifyBookingWhatsApp({ appointmentId: data.id, kind: "received" });
  }

  return { id: data.id, barberId, publicToken: data.public_token, deposit };
}
