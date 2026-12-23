"use server";

import { revalidatePath } from "next/cache";
import { staffAction, UUID_RE } from "@/lib/action-utils";
import { sendAndRecord } from "@/lib/agent/run";
import { refreshConnection } from "@/lib/agent/connection-health";
import { getConnection } from "@/lib/agent/store";
import type { ConversationMode } from "@/lib/supabase/types";

/**
 * Atendimento humano nas conversas do WhatsApp. O modo muda pela sessão (a
 * RLS e o grant por coluna só deixam alterar `mode` da própria barbearia);
 * a resposta do barbeiro sai pela Evolution e é gravada pela service role.
 */

function done(id: string) {
  revalidatePath("/admin/conversas");
  revalidatePath(`/admin/conversas/${id}`);
}

export async function setMode(conversationId: string, mode: ConversationMode) {
  const { error, ctx } = await staffAction();
  if (!ctx) return { error };
  if (!UUID_RE.test(conversationId) || (mode !== "agente" && mode !== "humano")) {
    return { error: "Pedido inválido." };
  }
  const { data, error: dbError } = await ctx.supabase
    .from("whatsapp_conversations")
    .update({ mode })
    .eq("id", conversationId)
    .select("id");
  if (dbError || !data?.length) return { error: "Não foi possível mudar o atendimento." };
  done(conversationId);
  return { ok: true as const };
}

export async function sendReply(conversationId: string, text: string) {
  const { error, ctx } = await staffAction();
  if (!ctx) return { error };
  const body = text.trim();
  if (!UUID_RE.test(conversationId) || !body) return { error: "Escreva a mensagem." };
  if (body.length > 3000) return { error: "Mensagem muito longa." };

  // Lida pela sessão: a RLS garante que a conversa é desta barbearia.
  const { data: conversation } = await ctx.supabase
    .from("whatsapp_conversations")
    .select("id, barbershop_id, remote_jid, mode")
    .eq("id", conversationId)
    .maybeSingle();
  if (!conversation) return { error: "Conversa não encontrada." };

  const saved = await getConnection(ctx.barbershop.id);
  const connection = saved && (await refreshConnection(saved)).connection;
  if (!connection || connection.status !== "conectado") {
    return { error: "O WhatsApp não está conectado. Veja em Ajustes." };
  }

  // Quem responde à mão assume a conversa: o agente não atropela o barbeiro.
  if (conversation.mode !== "humano") {
    await ctx.supabase.from("whatsapp_conversations").update({ mode: "humano" }).eq("id", conversation.id);
  }
  const sent = await sendAndRecord(connection.instance_name, conversation, body, "barbeiro");
  if (!sent.ok) return { error: "Não foi possível enviar. Responda pelo seu WhatsApp e confira a conexão em Ajustes." };
  done(conversationId);
  return { ok: true as const };
}
