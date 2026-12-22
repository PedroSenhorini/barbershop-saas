import { tool } from "ai";
import { z } from "zod";
import { bookAppointment, computeAvailability } from "@/lib/availability";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyPresenceConfirmed } from "@/lib/push-send";
import type { AppointmentStatus, Barbershop, WhatsAppConversation } from "@/lib/supabase/types";
import { dateIsoInZone, formatDayLong, formatTime } from "@/lib/time";
import { normalizePhoneWithDdi, phoneVariants, samePhone, toLocalPhone } from "@/lib/agent/phone";
import { checkCustomerChange, validateSlotDate, validateStart } from "@/lib/agent/rules";
import { setConversationMode, updateConversation } from "@/lib/agent/store";
import type { PromptBarber, PromptService } from "@/lib/agent/prompt";

/**
 * Ferramentas do agente. Tudo que identifica a barbearia e o cliente vem do
 * contexto (conversa já conferida no banco), nunca de um argumento do modelo.
 * Agendar e remarcar passam por bookAppointment, como o site e o painel.
 * Erros voltam como { erro } para o modelo explicar ao cliente.
 */

export type AgentContext = {
  shop: Pick<Barbershop, "id" | "name" | "timezone" | "weekly_hours" | "active">;
  services: PromptService[];
  barbers: PromptBarber[];
  conversation: Pick<WhatsAppConversation, "id" | "customer_phone" | "customer_name">;
  siteUrl: string;
  now: Date;
  /** Marcado quando chamar_barbeiro roda: o agente para de responder. */
  handedOff: boolean;
};

const INACTIVE: AppointmentStatus[] = ["cancelado", "faltou", "finalizado"];
const MAX_SLOTS = 8;

function whenLabel(iso: string, tz: string) {
  return `${formatDayLong(dateIsoInZone(new Date(iso), tz))}, às ${formatTime(iso, tz)}`;
}

/** Telefone local do cliente (como o site grava), ou null se ainda não sabemos. */
function customerLocalPhone(ctx: AgentContext) {
  return ctx.conversation.customer_phone ? toLocalPhone(ctx.conversation.customer_phone) : null;
}

const NEED_PHONE = { erro: "Ainda não sei o WhatsApp deste cliente. Peça o número com DDD e use informar_telefone." };

async function loadOwnAppointment(ctx: AgentContext, appointmentId: string) {
  const { data } = await createAdminClient()
    .from("appointments")
    .select("id, service_id, barber_id, customer_name, customer_phone, scheduled_at, status")
    .eq("id", appointmentId)
    .eq("barbershop_id", ctx.shop.id)
    .maybeSingle().throwOnError();
  return data;
}

async function cancelIfStill(ctx: AgentContext, id: string, status: AppointmentStatus) {
  const { data } = await createAdminClient()
    .from("appointments")
    .update({ status: "cancelado" })
    .eq("id", id)
    .eq("barbershop_id", ctx.shop.id)
    .eq("status", status)
    .select("id");
  return Boolean(data?.length);
}

export function createAgentTools(ctx: AgentContext) {
  const tz = ctx.shop.timezone;
  const findService = (id: string) => ctx.services.find((s) => s.id === id);
  const barberOk = (id?: string | null) => !id || ctx.barbers.some((b) => b.id === id);

  return {
    listar_servicos: tool({
      description: "Lista os serviços ativos da barbearia com preço, duração e servico_id.",
      inputSchema: z.object({}),
      execute: async () => ({
        servicos: ctx.services.map((s) => ({
          servico_id: s.id,
          nome: s.name,
          preco: Number(s.price),
          duracao_min: s.duration_minutes,
        })),
      }),
    }),

    horarios_livres: tool({
      description:
        "Horários livres para um serviço num dia (AAAA-MM-DD). barbeiro_id é opcional (sem ele, qualquer profissional). Devolve no máximo 8 inícios.",
      inputSchema: z.object({
        servico_id: z.string().uuid(),
        data: z.string(),
        barbeiro_id: z.string().uuid().nullish(),
      }),
      execute: async ({ servico_id, data, barbeiro_id }) => {
        if (!ctx.shop.active) return { erro: "A agenda online está pausada. Chame o barbeiro." };
        const service = findService(servico_id);
        if (!service) return { erro: "Serviço não encontrado. Use listar_servicos." };
        if (!barberOk(barbeiro_id)) return { erro: "Barbeiro não encontrado." };
        const dateError = validateSlotDate(data, dateIsoInZone(ctx.now, tz));
        if (dateError) return { erro: dateError };

        const slots = await computeAvailability({
          barbershop: ctx.shop,
          service,
          barberId: barbeiro_id ?? null,
          dateIso: data,
        });
        return {
          data,
          dia: formatDayLong(data),
          total_livres: slots.length,
          horarios: slots.slice(0, MAX_SLOTS).map((s) => ({ inicio_iso: s.iso, hora: s.label })),
        };
      },
    }),

    agendar: tool({
      description:
        "Agenda um horário. Só use depois que o cliente confirmou serviço, dia, hora e nome. inicio_iso deve vir de horarios_livres.",
      inputSchema: z.object({
        servico_id: z.string().uuid(),
        inicio_iso: z.string(),
        nome: z.string().trim().min(2).max(80),
        barbeiro_id: z.string().uuid().nullish(),
      }),
      execute: async ({ servico_id, inicio_iso, nome, barbeiro_id }) => {
        const phone = customerLocalPhone(ctx);
        if (!phone) return NEED_PHONE;
        if (!findService(servico_id)) return { erro: "Serviço não encontrado. Use listar_servicos." };
        if (!barberOk(barbeiro_id)) return { erro: "Barbeiro não encontrado." };
        const startError = validateStart(inicio_iso, ctx.now);
        if (startError) return { erro: startError };

        const result = await bookAppointment({
          barbershopId: ctx.shop.id,
          serviceId: servico_id,
          barberId: barbeiro_id ?? null,
          scheduledAt: new Date(inicio_iso).toISOString(),
          customerName: nome,
          customerPhone: phone,
          status: "solicitado",
          source: "whatsapp",
        });
        if ("error" in result) return { erro: result.error };
        const barber = ctx.barbers.find((b) => b.id === result.barberId);
        return {
          ok: true,
          status: "aguardando confirmação da barbearia",
          quando: whenLabel(inicio_iso, tz),
          barbeiro: barber?.full_name ?? null,
          link: `${ctx.siteUrl}/h/${result.publicToken}`,
        };
      },
    }),

    meus_agendamentos: tool({
      description: "Agendamentos futuros deste cliente (pelo número desta conversa).",
      inputSchema: z.object({}),
      execute: async () => {
        const phone = customerLocalPhone(ctx);
        if (!phone) return NEED_PHONE;
        const { data } = await createAdminClient()
          .from("appointments")
          .select("id, scheduled_at, status, public_token, service:services(name), barber:users(full_name)")
          .eq("barbershop_id", ctx.shop.id)
          .in("customer_phone", phoneVariants(phone))
          .not("status", "in", `(${INACTIVE.join(",")})`)
          .gt("scheduled_at", ctx.now.toISOString())
          .order("scheduled_at")
          .limit(10).throwOnError();
        return {
          agendamentos: (data ?? []).map((a) => ({
            appointment_id: a.id,
            quando: whenLabel(a.scheduled_at, tz),
            servico: (a.service as { name: string } | null)?.name ?? null,
            barbeiro: (a.barber as { full_name: string } | null)?.full_name ?? null,
            status: a.status === "solicitado" ? "aguardando confirmação" : a.status,
            link: `${ctx.siteUrl}/h/${a.public_token}`,
          })),
        };
      },
    }),

    cancelar: tool({
      description: "Cancela um agendamento deste cliente. Confirme com o cliente antes.",
      inputSchema: z.object({ appointment_id: z.string().uuid() }),
      execute: async ({ appointment_id }) => {
        const appt = await loadOwnAppointment(ctx, appointment_id);
        if (!appt) return { erro: "Agendamento não encontrado." };
        const error = checkCustomerChange({
          appointmentPhone: appt.customer_phone,
          conversationLocalPhone: customerLocalPhone(ctx),
          status: appt.status,
          startsAt: new Date(appt.scheduled_at),
          now: ctx.now,
        });
        if (error) return { erro: error };
        if (!(await cancelIfStill(ctx, appt.id, appt.status))) {
          return { erro: "Não consegui cancelar agora. Chame o barbeiro." };
        }
        return { ok: true, cancelado: whenLabel(appt.scheduled_at, tz) };
      },
    }),

    remarcar: tool({
      description:
        "Troca um agendamento deste cliente para outro início (de horarios_livres), mesmo serviço e barbeiro. Confirme com o cliente antes.",
      inputSchema: z.object({ appointment_id: z.string().uuid(), novo_inicio_iso: z.string() }),
      execute: async ({ appointment_id, novo_inicio_iso }) => {
        const appt = await loadOwnAppointment(ctx, appointment_id);
        if (!appt) return { erro: "Agendamento não encontrado." };
        const error =
          checkCustomerChange({
            appointmentPhone: appt.customer_phone,
            conversationLocalPhone: customerLocalPhone(ctx),
            status: appt.status,
            startsAt: new Date(appt.scheduled_at),
            now: ctx.now,
          }) ?? validateStart(novo_inicio_iso, ctx.now);
        if (error) return { erro: error };

        // Primeiro reserva o novo (pela regra única de agenda); só então
        // cancela o antigo. Se o novo falhar, o cliente não fica sem horário.
        const result = await bookAppointment({
          barbershopId: ctx.shop.id,
          serviceId: appt.service_id,
          barberId: appt.barber_id ?? "",
          scheduledAt: new Date(novo_inicio_iso).toISOString(),
          customerName: appt.customer_name,
          customerPhone: appt.customer_phone,
          status: "solicitado",
          source: "whatsapp",
          replacingAppointmentId: appt.id,
        });
        if ("error" in result) return { erro: result.error };
        const oldCancelled = await cancelIfStill(ctx, appt.id, appt.status);
        return {
          ok: true,
          status: "aguardando confirmação da barbearia",
          antes: whenLabel(appt.scheduled_at, tz),
          agora: whenLabel(novo_inicio_iso, tz),
          link: `${ctx.siteUrl}/h/${result.publicToken}`,
          aviso: oldCancelled ? undefined : "O horário antigo não pôde ser cancelado automaticamente; a barbearia vai ajustar.",
        };
      },
    }),

    informar_telefone: tool({
      description: "Registra o WhatsApp do cliente (com DDD) quando o número não veio na conversa.",
      inputSchema: z.object({ telefone: z.string().min(8).max(20) }),
      execute: async ({ telefone }) => {
        const phone = normalizePhoneWithDdi(telefone);
        if (!phone) return { erro: "Número inválido. Peça com DDD, ex.: (11) 91234-5678." };
        const { error } = await updateConversation(ctx.conversation.id, { customer_phone: phone });
        if (error?.code === "23505") {
          // O mesmo número já tem outra conversa: deixa a equipe juntar.
          await setConversationMode(ctx.conversation.id, "humano", "Número informado já tem outra conversa");
          ctx.handedOff = true;
          return { erro: "Esse número já está em outra conversa. Avise que alguém da equipe vai continuar." };
        }
        if (error) return { erro: "Não consegui salvar o número agora." };
        ctx.conversation.customer_phone = phone;
        return { ok: true };
      },
    }),

    confirmar_presenca: tool({
      description:
        "Registra que o cliente CONFIRMOU que vem ao horário (ele respondeu 'confirmo', 'tô lá', 'pode confirmar' a uma mensagem de confirmação ou lembrete). Só vale para horário já confirmado pela barbearia. Avisa a equipe no painel.",
      inputSchema: z.object({ appointment_id: z.string().uuid() }),
      execute: async ({ appointment_id }) => {
        const appt = await loadOwnAppointment(ctx, appointment_id);
        if (!appt) return { erro: "Agendamento não encontrado." };
        const phone = customerLocalPhone(ctx);
        if (!phone || !samePhone(appt.customer_phone, phone)) {
          return { erro: "Esse agendamento não está no seu número, então não posso mexer nele." };
        }
        if (new Date(appt.scheduled_at) <= ctx.now) return { erro: "Esse horário já passou." };
        if (appt.status === "solicitado") {
          return { erro: "A barbearia ainda não confirmou esse horário. Diga que ela confirma em seguida e você avisa." };
        }
        if (appt.status !== "confirmado") return { erro: "Esse horário não está mais ativo." };
        const { data } = await createAdminClient()
          .from("appointments")
          .update({ customer_confirmed_at: ctx.now.toISOString() })
          .eq("id", appt.id)
          .eq("barbershop_id", ctx.shop.id)
          .eq("status", "confirmado")
          .is("customer_confirmed_at", null)
          .select("id");
        // Já confirmado antes: não avisa a equipe de novo.
        if (data?.length) {
          notifyPresenceConfirmed({
            barbershopId: ctx.shop.id,
            barberId: appt.barber_id ?? "",
            customerName: appt.customer_name,
            serviceId: appt.service_id,
            scheduledAt: appt.scheduled_at,
            timezone: tz,
          });
        }
        return { ok: true, confirmado: whenLabel(appt.scheduled_at, tz) };
      },
    }),

    chamar_barbeiro: tool({
      description:
        "Passa a conversa para a equipe (o agente para de responder). Use quando o cliente pedir uma pessoa, reclamar ou o pedido fugir das ferramentas.",
      inputSchema: z.object({ motivo: z.string().trim().min(3).max(200) }),
      execute: async ({ motivo }) => {
        await setConversationMode(ctx.conversation.id, "humano", motivo);
        ctx.handedOff = true;
        return { ok: true, mensagem_sugerida: "Avise que alguém da equipe vai responder em breve." };
      },
    }),
  };
}
