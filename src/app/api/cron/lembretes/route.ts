import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import {
  canSendRemindersAt,
  REMINDER_GAP_MS,
  reminderWindow,
  SAME_DAY_MIN_AGE_MS,
  todayReminderWindow,
} from "@/lib/agent/limits";
import { canNotifyAutomatically } from "@/lib/agent/connection-health";
import { sendAndRecord } from "@/lib/agent/run";
import { upsertConversation } from "@/lib/agent/store";
import { createAdminClient } from "@/lib/supabase/admin";
import { REMINDER_COLUMN, reminderStamp } from "@/lib/reminder-queue";
import { dateIsoInZone, formatDayLong, formatTime } from "@/lib/time";
import { reminderMessage, todayReminderMessage, toWhatsAppNumber } from "@/lib/whatsapp";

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

      // Servidor fora: não tenta um por um. Ficam na fila de "Lembrar clientes".
      // Também religa quem voltou sem o sistema perceber.
      if (!(await canNotifyAutomatically(conn.barbershop_id))) {
        return { shop: conn.barbershop_id, sent: 0, skipped: "WhatsApp desconectado" };
      }

      // Duas passadas, nesta ordem: o lembrete do dia (urgente) e o da véspera.
      let sent = 0;
      let failed = false;
      for (const day of ["today", "tomorrow"] as const) {
        const column = REMINDER_COLUMN[day];
        const w =
          day === "tomorrow"
            ? reminderWindow(now.getTime(), shop.timezone)
            : todayReminderWindow(now.getTime(), shop.timezone);
        let query = admin
          .from("appointments")
          .select("id, customer_name, customer_phone, scheduled_at, public_token, service:services(name), barber:users(full_name)")
          .eq("barbershop_id", conn.barbershop_id)
          .in("status", ["solicitado", "confirmado"])
          .is(column, null)
          .gte("scheduled_at", w.from.toISOString())
          .lt("scheduled_at", w.to.toISOString());
        // Quem acabou de marcar não precisa do lembrete do dia.
        if (day === "today") query = query.lt("created_at", new Date(now.getTime() - SAME_DAY_MIN_AGE_MS).toISOString());
        const { data: appts, error: apptsError } = await query.order("scheduled_at").limit(100);
        // Sem lançar: a falha de uma barbearia não pode parar as outras.
        if (apptsError) {
          console.error(`[lembretes] falha ao ler a agenda (${day}) de ${conn.barbershop_id}:`, apptsError.message);
          failed = true;
          continue;
        }

        for (const appt of appts ?? []) {
          if (Date.now() > deadline) break;
          // Reserva o envio antes de mandar: duas execuções do cron ao mesmo
          // tempo não lembram o mesmo cliente duas vezes.
          const { data: claimed } = await admin
            .from("appointments")
            .update(reminderStamp(day, new Date().toISOString()))
            .eq("id", appt.id)
            .is(column, null)
            .select("id");
          if (!claimed?.length) continue;

          const phone = toWhatsAppNumber(appt.customer_phone);
          const conversation = await upsertConversation(conn.barbershop_id, {
            remoteJid: `${phone}@s.whatsapp.net`,
            phone,
            pushName: appt.customer_name,
          });
          const compose = day === "today" ? todayReminderMessage : reminderMessage;
          const text = compose({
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
            await admin.from("appointments").update(reminderStamp(day, null)).eq("id", appt.id);
            console.error(`[lembretes] falha ao enviar ${appt.id}:`, result.error);
          }
          await sleep(REMINDER_GAP_MS);
        }
      }
      return failed ? { shop: conn.barbershop_id, sent, skipped: "erro ao ler a agenda" } : { shop: conn.barbershop_id, sent };
    }),
  );

  return Response.json({ ok: true, results });
}
