import { after } from "next/server";
import { getConnection, insertMessage, upsertConversation } from "@/lib/agent/store";
import { sendText } from "@/lib/evolution";
import { createAdminClient } from "@/lib/supabase/admin";
import { dateIsoInZone, formatDayLong, formatTime } from "@/lib/time";
import { bookingReceivedMessage, confirmationMessage, declineMessage, toWhatsAppNumber } from "@/lib/whatsapp";

/**
 * Mensagem automática pelo WhatsApp da barbearia quando o cliente marca:
 * "received" na hora do pedido (com boas-vindas se for a primeira vez dele) e
 * "confirmed" quando a equipe confirma e "declined" quando recusa. Só sai se o WhatsApp estiver conectado
 * e nunca derruba o agendamento: qualquer falha vira só um log.
 */
export type BookingNotice = { appointmentId: string; kind: "received" | "confirmed" | "declined" };

async function send({ appointmentId, kind }: BookingNotice) {
  try {
    const admin = createAdminClient();
    const { data: appt } = await admin
      .from("appointments")
      .select(
        "id, barbershop_id, customer_name, customer_phone, scheduled_at, public_token, service:services(name), barber:users(full_name)",
      )
      .eq("id", appointmentId)
      .maybeSingle();
    if (!appt) return;

    const connection = await getConnection(appt.barbershop_id);
    if (!connection || connection.status !== "conectado") return;

    const { data: shop } = await admin
      .from("barbershops")
      .select("name, timezone")
      .eq("id", appt.barbershop_id)
      .maybeSingle();
    if (!shop) return;

    let welcome = false;
    if (kind === "received") {
      const { count } = await admin
        .from("appointments")
        .select("id", { count: "exact", head: true })
        .eq("barbershop_id", appt.barbershop_id)
        .eq("customer_phone", appt.customer_phone);
      welcome = (count ?? 0) <= 1;
    }

    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");
    const data = {
      customerName: appt.customer_name,
      serviceName: (appt.service as { name: string } | null)?.name ?? "seu atendimento",
      dayLabel: formatDayLong(dateIsoInZone(new Date(appt.scheduled_at), shop.timezone)),
      timeLabel: formatTime(appt.scheduled_at, shop.timezone),
      barbershopName: shop.name,
      barberName: (appt.barber as { full_name: string } | null)?.full_name,
      customerLink: siteUrl ? `${siteUrl}/h/${appt.public_token}` : undefined,
    };
    const text =
      kind === "confirmed"
        ? confirmationMessage(data)
        : kind === "declined"
          ? declineMessage(data)
          : bookingReceivedMessage({ ...data, welcome });

    const phone = toWhatsAppNumber(appt.customer_phone);
    const conversation = await upsertConversation(appt.barbershop_id, {
      remoteJid: `${phone}@s.whatsapp.net`,
      phone,
      pushName: appt.customer_name,
    });
    if (!conversation) return;
    const sent = await sendText(connection.instance_name, conversation.remote_jid, text);
    if (!sent.ok) {
      console.error(`[aviso-agendamento] falha ao enviar ${appointmentId}:`, sent.error);
      return;
    }
    await insertMessage({ conversation, direction: "out", author: "agente", body: text, externalId: sent.data.externalId });
  } catch (e) {
    console.error(`[aviso-agendamento] erro em ${appointmentId}:`, e);
  }
}

/** Dispara depois da resposta (`after`); fora de uma requisição, roda direto. */
export function notifyBookingWhatsApp(notice: BookingNotice): void {
  try {
    after(() => send(notice));
  } catch {
    void send(notice);
  }
}
