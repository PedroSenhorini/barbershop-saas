"use server";

import { revalidatePath } from "next/cache";
import { staffAction, UUID_RE } from "@/lib/action-utils";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Marca que o lembrete deste agendamento já foi enviado (sai da fila e o envio
 * automático, nas barbearias que o têm, não repete a mensagem).
 *
 * O painel não tem permissão de gravar reminder_sent_at no banco, então a
 * gravação usa a chave de servidor, depois de confirmar com a sessão da pessoa
 * (que só enxerga a própria barbearia) que o agendamento é dela.
 */
export async function markReminded(appointmentId: string) {
  const { error, ctx } = await staffAction();
  if (!ctx) return { error };
  if (!UUID_RE.test(appointmentId)) return { error: "Agendamento inválido." };

  const { data: visible } = await ctx.supabase.from("appointments").select("id").eq("id", appointmentId);
  if (!visible?.length) return { error: "Agendamento não encontrado." };

  const { error: dbError } = await createAdminClient()
    .from("appointments")
    .update({ reminder_sent_at: new Date().toISOString() })
    .eq("id", appointmentId)
    .eq("barbershop_id", ctx.barbershop.id)
    .is("reminder_sent_at", null);
  if (dbError) return { error: "Não foi possível marcar." };

  revalidatePath("/admin/lembrar");
  revalidatePath("/admin");
  return { error: null };
}
