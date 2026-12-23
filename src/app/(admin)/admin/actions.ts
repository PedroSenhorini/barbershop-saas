"use server";

import type { PaymentMethod } from "@/lib/supabase/types";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getStaffContext } from "@/lib/auth";
import { canNotifyAutomatically } from "@/lib/agent/connection-health";
import { notifyBookingWhatsApp } from "@/lib/agent/booking-notify";
import { bookAppointment, computeAvailability, type Slot } from "@/lib/availability";
import { onlyDigits } from "@/lib/format";
import { packageErrorMessage } from "@/lib/packages";
import { isValidDateIso, todayIso } from "@/lib/time";

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

const statusSchema = z.enum([
  "solicitado",
  "confirmado",
  "a_caminho",
  "em_andamento",
  "finalizado",
  "cancelado",
  "faltou",
]);

const paymentSchema = z.object({
  method: z.enum(["dinheiro", "pix", "cartao", "fiado", "plano"]),
  amount: z.number().min(0, "Valor inválido.").max(100_000, "Valor inválido."),
});

export async function updateAppointmentStatus(
  appointmentId: string,
  status: string,
  payment?: z.input<typeof paymentSchema>,
  /** A tela cuida do aviso ao cliente (abre o WhatsApp ou o barbeiro escolheu não avisar). */
  notifiedByHand = false,
) {
  const parsedStatus = statusSchema.safeParse(status);
  if (!parsedStatus.success) return { error: "Status inválido." };

  // Pagamento só existe em atendimento finalizado: sair de "finalizado"
  // (desfazer, voltar para confirmado) limpa, para o caixa não contar errado.
  let paymentFields: { payment_method: PaymentMethod | null; amount_paid: number | null } = {
    payment_method: null,
    amount_paid: null,
  };
  if (parsedStatus.data === "finalizado" && payment) {
    const parsedPayment = paymentSchema.safeParse(payment);
    if (!parsedPayment.success) return { error: parsedPayment.error.issues[0].message };
    const { method } = parsedPayment.data;
    paymentFields = {
      payment_method: method,
      // Plano: a receita entra pela mensalidade do Clube, não pelo atendimento.
      amount_paid: method === "plano" ? 0 : Math.round(parsedPayment.data.amount * 100) / 100,
    };
  }

  const supabase = await createClient();
  if (paymentFields.payment_method === "plano" || paymentFields.payment_method === "fiado") {
    const { data: appt, error: apptError } = await supabase
      .from("appointments")
      .select("customer_id")
      .eq("id", appointmentId)
      .maybeSingle();
    if (apptError) return { error: "Não foi possível consultar agora. Tente de novo." };
    if (!appt?.customer_id) return { error: "Este atendimento não tem cliente cadastrado." };
    if (paymentFields.payment_method === "plano") {
      const { count, error: clubError } = await supabase
        .from("club_subscriptions")
        .select("id", { count: "exact", head: true })
        .eq("customer_id", appt.customer_id)
        .eq("status", "ativa");
      if (clubError) return { error: "Não foi possível consultar o Clube agora. Tente de novo." };
      if (!count) return { error: "Este cliente não tem assinatura ativa no Clube." };
    }
  }
  // Quem estava só "solicitado" e foi confirmado ou recusado agora recebe o aviso no WhatsApp.
  let shopToNotify: string | null = null;
  if (parsedStatus.data === "confirmado" || parsedStatus.data === "cancelado") {
    const { data: before } = await supabase.from("appointments").select("status, barbershop_id").eq("id", appointmentId).maybeSingle();
    if (before?.status === "solicitado") shopToNotify = before.barbershop_id;
  }
  // RLS garante que só agendamentos da própria barbearia são alterados.
  const { data, error } = await supabase
    .from("appointments")
    .update({ status: parsedStatus.data, ...paymentFields })
    .eq("id", appointmentId)
    .select("id");

  if (error || !data?.length) {
    return {
      error:
        error?.code === "23P01"
          ? "Esse horário já foi ocupado por outro agendamento."
          : "Não foi possível atualizar o agendamento.",
    };
  }

  // A tela já abriu o WhatsApp com a mensagem pronta: mandar também sozinho repetiria.
  let customerNotNotified = false;
  if (shopToNotify && !notifiedByHand) {
    // Uma falha aqui não desfaz o que já foi salvo: o barbeiro só avisa à mão.
    if (await canNotifyAutomatically(shopToNotify).catch(() => false)) {
      notifyBookingWhatsApp({ appointmentId, kind: parsedStatus.data === "confirmado" ? "confirmed" : "declined" });
    } else {
      customerNotNotified = true;
    }
  }

  revalidatePath("/admin");
  revalidatePath("/admin/financeiro");
  revalidatePath("/admin/pacotes");
  return { success: true as const, customerNotNotified };
}

/**
 * Finaliza o atendimento pagando com uma sessão do pacote do cliente. Toda a
 * conferência (saldo, validade, serviço, cliente, atendimento em aberto) é feita
 * no banco, de forma atômica; aqui só traduzimos o erro.
 */
export async function finishWithPackage(appointmentId: string, customerPackageId: string) {
  const ids = z.object({ a: z.string().uuid(), p: z.string().uuid() }).safeParse({ a: appointmentId, p: customerPackageId });
  if (!ids.success) return { error: "Pacote inválido." };
  const ctx = await getStaffContext();
  if (!ctx) return { error: "Sessão expirada. Entre de novo." };

  const { error } = await ctx.supabase.rpc("finish_with_package", {
    p_appointment_id: ids.data.a,
    p_customer_package_id: ids.data.p,
    p_today: todayIso(ctx.barbershop.timezone),
  });
  if (error) return { error: packageErrorMessage(error, "Não foi possível usar o pacote.") };

  revalidatePath("/admin");
  revalidatePath("/admin/financeiro");
  revalidatePath("/admin/pacotes");
  return { success: true as const };
}

/**
 * A equipe confirma que o Pix do sinal chegou. O painel só pode gravar
 * deposit_paid_at (grant por coluna); o valor exigido é gravado pelo servidor
 * no agendamento. RLS limita a agendamentos da própria barbearia.
 */
export async function markDepositPaid(appointmentId: string) {
  const id = z.string().uuid().safeParse(appointmentId);
  if (!id.success) return { error: "Agendamento inválido." };
  const ctx = await getStaffContext();
  if (!ctx) return { error: "Sessão expirada. Entre de novo." };

  const { data, error } = await ctx.supabase
    .from("appointments")
    .update({ deposit_paid_at: new Date().toISOString() })
    .eq("id", id.data)
    .gt("deposit_amount", 0)
    .is("deposit_paid_at", null)
    .select("id");
  if (error) {
    console.error("[sinal] falha ao marcar recebimento:", error.message);
    return { error: "Não foi possível marcar o sinal. Tente de novo." };
  }
  if (!data?.length) return { error: "Este agendamento não tem sinal pendente." };

  revalidatePath("/admin");
  return { success: true as const };
}

export async function getPanelSlots(
  serviceId: string,
  barberId: string | null,
  dateIso: string,
): Promise<{ slots: Slot[] } | { error: string }> {
  const ctx = await getStaffContext();
  if (!ctx) return { error: "Sessão expirada. Entre de novo." };
  if (!isValidDateIso(dateIso)) return { error: "Data inválida." };

  try {
    const { data: service } = await ctx.supabase
      .from("services")
      .select("duration_minutes")
      .eq("id", serviceId)
      .eq("barbershop_id", ctx.barbershop.id)
      .maybeSingle()
      .throwOnError();
    if (!service) return { error: "Serviço não encontrado." };

    const slots = await computeAvailability({
      barbershop: ctx.barbershop,
      service,
      barberId,
      dateIso,
      includePast: true,
    });
    return { slots };
  } catch (err) {
    console.error("[horarios] falha ao consultar o banco:", err);
    return { error: "Não foi possível consultar a agenda agora. Tente de novo." };
  }
}

export type CustomerHit = { id: string; name: string; phone: string };

// Sugestões de clientes já cadastrados ao digitar o nome no novo agendamento.
// O cadastro é ligado pelo telefone; escolher a sugestão preenche o telefone e
// assim o atendimento enxerga pacote, clube e cashback do cliente.
export async function searchCustomers(query: string): Promise<CustomerHit[]> {
  const ctx = await getStaffContext();
  if (!ctx) return [];
  const text = query.trim().slice(0, 60);
  if (text.length < 2) return [];

  // Escapa o que o ilike e o filtro or() tratam como sintaxe.
  const safe = text.replace(/[\\%_,()]/g, " ").trim();
  if (safe.length < 2) return [];
  const digits = onlyDigits(text);

  try {
    let q = ctx.supabase
      .from("customers")
      .select("id, name, phone")
      .eq("barbershop_id", ctx.barbershop.id)
      .order("name")
      .limit(5);
    q =
      digits.length >= 4
        ? q.or(`name.ilike.%${safe}%,phone.ilike.%${digits}%`)
        : q.ilike("name", `%${safe}%`);
    const { data } = await q.throwOnError();
    return (data ?? []) as CustomerHit[];
  } catch (err) {
    console.error("[clientes] falha na busca:", err);
    return [];
  }
}

const manualSchema = z.object({
  serviceId: z.string().uuid(),
  barberId: z.string().uuid().nullable(),
  scheduledAt: z.string().datetime(),
  customerName: z.string().trim().min(2, "Informe o nome do cliente.").max(120, "Nome muito longo."),
  customerPhone: z
    .string()
    .transform(onlyDigits)
    .refine((v) => v.length === 0 || v.length === 10 || v.length === 11, "Telefone inválido."),
});

/** Encaixe/agendamento feito pelo próprio barbeiro (cliente ligou ou chegou). */
export async function createManualAppointment(input: z.input<typeof manualSchema>) {
  const ctx = await getStaffContext();
  if (!ctx) return { error: "Sessão expirada. Entre de novo." };

  const parsed = manualSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const result = await bookAppointment({
    ...parsed.data,
    barbershopId: ctx.barbershop.id,
    status: "confirmado",
    fromPanel: true,
  });
  if ("error" in result) return result;

  revalidatePath("/admin");
  return { success: true as const };
}
