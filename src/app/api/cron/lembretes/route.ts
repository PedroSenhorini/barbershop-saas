import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { canSendRemindersAt, REMINDER_GAP_MS, reminderWindow } from "@/lib/agent/limits";
import { sendAndRecord } from "@/lib/agent/run";
import { upsertConversation } from "@/lib/agent/store";
import { createAdminClient } from "@/lib/supabase/admin";
import { dateIsoInZone, formatDayLong, formatTime } from "@/lib/time";
import { reminderMessage, toWhatsAppNumber } from "@/lib/whatsapp";

/**
 * Lembrete da véspera pelo WhatsApp (Cron da Vercel, uma vez por dia; ver
 * vercel.json). Para cada barbearia conectada e com o agente ligado:
 * agendamentos solicitados/confirmados de amanhã ainda sem lembrete. No máximo
 * 1 mensagem a cada 8 s por instância e nunca entre 21h e 8h no fuso da
 * barbearia. Para antes do limite de tempo da função; o que sobrar sai se a
 * rota for chamada de novo no mesmo dia.
 */

export const maxDuration = 300;
/** Folga para a última mensagem terminar antes de a Vercel encerrar a função. */
const TIME_BUDGET_MS = (maxDuration - 40) * 1000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function authorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization");
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

function localHour(now: Date, timeZone: string) {
  return Number(
    new Intl.DateTimeFormat("en-US", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(now),
  );
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) return new Response("Unauthorized", { status: 401 });

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin).replace(/\/$/, "");
  const admin = createAdminClient();
  const now = new Date();
  const deadline = now.getTime() + TIME_BUDGET_MS;

  const { data: connections, error: connectionsError } = await admin
    .from("whatsapp_connections")
    .select("barbershop_id, instance_name")
    .eq("status", "conectado")
    .eq("agent_enabled", true);
  const { data: shops, error: shopsError } = await admin
    .from("barbershops")
    .select("id, name, timezone, active")
    .in("id", (connections ?? []).map((c) => c.barbershop_id));

  // 500 em vez de "ok, nada a enviar": a falha aparece no log do Cron.
  const readError = connectionsError ?? shopsError;
  if (readError) {
    console.error("[lembretes] falha ao ler o banco:", readError.message);
    return Response.json({ ok: false }, { status: 500 });
  }

  // Uma fila por instância; instâncias diferentes correm em paralelo.
  const results = await Promise.all(
    (connections ?? []).map(async (conn) => {
      const shop = (shops ?? []).find((s) => s.id === conn.barbershop_id);
      if (!shop?.active) return { shop: conn.barbershop_id, sent: 0, skipped: "barbearia inativa" };
      if (!canSendRemindersAt(localHour(now, shop.timezone))) {
        return { shop: conn.barbershop_id, sent: 0, skipped: "fora do horário (21h–8h)" };
      }

      const { from, to } = reminderWindow(now.getTime(), shop.timezone);
      const { data: appts, error: apptsError } = await admin
        .from("appointments")
        .select("id, customer_name, customer_phone, scheduled_at, public_token, service:services(name), barber:users(full_name)")
        .eq("barbershop_id", conn.barbershop_id)
        .in("status", ["solicitado", "confirmado"])
        .is("reminder_sent_at", null)
        .gte("scheduled_at", from.toISOString())
        .lt("scheduled_at", to.toISOString())
        .order("scheduled_at")
        .limit(100);
      // Sem lançar: a falha de uma barbearia não pode parar as outras.
      if (apptsError) {
        console.error(`[lembretes] falha ao ler a agenda de ${conn.barbershop_id}:`, apptsError.message);
        return { shop: conn.barbershop_id, sent: 0, skipped: "erro ao ler a agenda" };
      }

      let sent = 0;
      for (const appt of appts ?? []) {
        if (Date.now() > deadline) break;
        // Reserva o envio antes de mandar: duas execuções do cron ao mesmo
        // tempo não lembram o mesmo cliente duas vezes.
        const { data: claimed } = await admin
          .from("appointments")
          .update({ reminder_sent_at: new Date().toISOString() })
          .eq("id", appt.id)
          .is("reminder_sent_at", null)
          .select("id");
        if (!claimed?.length) continue;

        const phone = toWhatsAppNumber(appt.customer_phone);
        const conversation = await upsertConversation(conn.barbershop_id, {
          remoteJid: `${phone}@s.whatsapp.net`,
          phone,
          pushName: appt.customer_name,
        });
        const text = reminderMessage({
          customerName: appt.customer_name,
          serviceName: (appt.service as { name: string } | null)?.name ?? "seu atendimento",
          dayLabel: formatDayLong(dateIsoInZone(new Date(appt.scheduled_at), shop.timezone)),
          timeLabel: formatTime(appt.scheduled_at, shop.timezone),
          barbershopName: shop.name,
          barberName: (appt.barber as { full_name: string } | null)?.full_name,
          customerLink: `${siteUrl}/h/${appt.public_token}`,
        });
        const result = conversation
          ? await sendAndRecord(conn.instance_name, conversation, text, "agente")
          : ({ ok: false, error: "conversa" } as const);

        if (result.ok) sent += 1;
        else {
          // Falhou: devolve para a próxima execução tentar de novo.
          await admin.from("appointments").update({ reminder_sent_at: null }).eq("id", appt.id);
          console.error(`[lembretes] falha ao enviar ${appt.id}:`, result.error);
        }
        await sleep(REMINDER_GAP_MS);
      }
      return { shop: conn.barbershop_id, sent };
    }),
  );

  return Response.json({ ok: true, results });
}
