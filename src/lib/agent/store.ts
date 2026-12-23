import { createAdminClient } from "@/lib/supabase/admin";
import type {
  MessageAuthor,
  WhatsAppConnection,
  WhatsAppConversation,
  WhatsAppMessage,
} from "@/lib/supabase/types";

/**
 * Acesso ao banco do agente de WhatsApp, sempre pela service role (as tabelas
 * não aceitam escrita da sessão). Usado só pelo webhook, pelo agente, pelo
 * cron e por ações do painel que já conferiram a sessão.
 */

const db = () => createAdminClient();

export async function getConnectionByInstance(instance: string) {
  const { data } = await db()
    .from("whatsapp_connections")
    .select("*")
    .eq("instance_name", instance)
    .maybeSingle().throwOnError();
  return (data as WhatsAppConnection | null) ?? null;
}

export async function getConnection(barbershopId: string) {
  const { data } = await db()
    .from("whatsapp_connections")
    .select("*")
    .eq("barbershop_id", barbershopId)
    .maybeSingle().throwOnError();
  return (data as WhatsAppConnection | null) ?? null;
}

export async function updateConnection(barbershopId: string, patch: Partial<WhatsAppConnection>) {
  await db()
    .from("whatsapp_connections")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("barbershop_id", barbershopId);
}

/** Marca a queda. Devolve true só para quem marcou primeiro: assim o dono recebe um aviso, não vários. */
export async function markConnectionDown(barbershopId: string): Promise<boolean> {
  const { data } = await db()
    .from("whatsapp_connections")
    .update({ status: "desconectado", updated_at: new Date().toISOString() })
    .eq("barbershop_id", barbershopId)
    .eq("status", "conectado")
    .select("barbershop_id")
    .throwOnError();
  return (data ?? []).length > 0;
}

/**
 * Acha a conversa do contato ou cria. Procura pelo JID e, se não achar, pelo
 * telefone (o mesmo cliente pode voltar como @lid). Responde sempre para o
 * último JID que escreveu.
 */
export async function upsertConversation(
  barbershopId: string,
  contact: { remoteJid: string; phone: string | null; pushName: string | null },
): Promise<WhatsAppConversation | null> {
  const client = db();
  const find = async () => {
    const byJid = await client
      .from("whatsapp_conversations")
      .select("*")
      .eq("barbershop_id", barbershopId)
      .eq("remote_jid", contact.remoteJid)
      .maybeSingle().throwOnError();
    if (byJid.data) return byJid.data as WhatsAppConversation;
    if (!contact.phone) return null;
    const byPhone = await client
      .from("whatsapp_conversations")
      .select("*")
      .eq("barbershop_id", barbershopId)
      .eq("customer_phone", contact.phone)
      .maybeSingle().throwOnError();
    return (byPhone.data as WhatsAppConversation | null) ?? null;
  };

  const existing = await find();
  if (existing) {
    const patch: Partial<WhatsAppConversation> = { last_message_at: new Date().toISOString() };
    if (existing.remote_jid !== contact.remoteJid) patch.remote_jid = contact.remoteJid;
    if (!existing.customer_phone && contact.phone) patch.customer_phone = contact.phone;
    if (!existing.customer_name && contact.pushName) patch.customer_name = contact.pushName.slice(0, 120);
    const { data } = await client
      .from("whatsapp_conversations")
      .update(patch)
      .eq("id", existing.id)
      .select("*")
      .single();
    return (data as WhatsAppConversation | null) ?? existing;
  }

  const { data, error } = await client
    .from("whatsapp_conversations")
    .insert({
      barbershop_id: barbershopId,
      remote_jid: contact.remoteJid,
      customer_phone: contact.phone,
      customer_name: contact.pushName?.slice(0, 120) ?? null,
    })
    .select("*")
    .single();
  // Duas mensagens do mesmo contato ao mesmo tempo: a outra criou primeiro.
  if (error?.code === "23505") return find();
  return (data as WhatsAppConversation | null) ?? null;
}

export async function getConversation(id: string) {
  const { data } = await db().from("whatsapp_conversations").select("*").eq("id", id).maybeSingle().throwOnError();
  return (data as WhatsAppConversation | null) ?? null;
}

/**
 * Passa a conversa do agente para a equipe. Devolve true só quando ela mudou
 * agora: se já estava com a equipe, nada muda (e o aviso não se repete).
 */
export async function markHandedOff(id: string, reason: string): Promise<boolean> {
  const { data, error } = await db()
    .from("whatsapp_conversations")
    .update({ mode: "humano", handoff_reason: reason })
    .eq("id", id)
    .eq("mode", "agente")
    .select("id");
  if (error) console.error("[agente] falha ao passar a conversa para a equipe:", error.message);
  return Boolean(data?.length);
}

export async function updateConversation(id: string, patch: Partial<WhatsAppConversation>) {
  return db().from("whatsapp_conversations").update(patch).eq("id", id);
}

/**
 * Grava uma mensagem. `duplicate` quando o external_id já existe para a
 * barbearia (o webhook entregou a mesma mensagem de novo).
 */
export async function insertMessage(input: {
  conversation: Pick<WhatsAppConversation, "id" | "barbershop_id">;
  direction: "in" | "out";
  author: MessageAuthor;
  body: string;
  externalId: string | null;
}): Promise<{ duplicate: true } | { duplicate: false; message: WhatsAppMessage }> {
  const { data, error } = await db()
    .from("whatsapp_messages")
    .insert({
      conversation_id: input.conversation.id,
      barbershop_id: input.conversation.barbershop_id,
      direction: input.direction,
      author: input.author,
      body: input.body.slice(0, 8000),
      external_id: input.externalId,
    })
    .select("*")
    .single();
  if (error?.code === "23505") return { duplicate: true };
  if (error || !data) throw new Error(`Falha ao gravar mensagem: ${error?.message}`);
  await db()
    .from("whatsapp_conversations")
    .update({ last_message_at: (data as WhatsAppMessage).created_at })
    .eq("id", input.conversation.id);
  return { duplicate: false, message: data as WhatsAppMessage };
}

/** Últimas mensagens da conversa, da mais antiga para a mais nova. */
export async function recentMessages(conversationId: string, limit: number) {
  const { data } = await db()
    .from("whatsapp_messages")
    .select("*")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(limit).throwOnError();
  return ((data ?? []) as WhatsAppMessage[]).reverse();
}

/** Mensagem recebida mais nova da conversa (para juntar rajadas). */
export async function latestInboundId(conversationId: string) {
  const { data } = await db()
    .from("whatsapp_messages")
    .select("id")
    .eq("conversation_id", conversationId)
    .eq("direction", "in")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle().throwOnError();
  return data?.id ?? null;
}

/** Quando o agente respondeu pela última vez nesta conversa (ms), ou null. */
export async function lastAgentReplyAt(conversationId: string) {
  const { data } = await db()
    .from("whatsapp_messages")
    .select("created_at")
    .eq("conversation_id", conversationId)
    .eq("author", "agente")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle().throwOnError();
  return data ? new Date(data.created_at).getTime() : null;
}

export async function countAgentRepliesSince(conversationId: string, since: Date) {
  const { count } = await db()
    .from("whatsapp_messages")
    .select("id", { count: "exact", head: true })
    .eq("conversation_id", conversationId)
    .eq("author", "agente")
    .gte("created_at", since.toISOString()).throwOnError();
  return count ?? 0;
}
