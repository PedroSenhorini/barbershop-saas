import { notFound } from "next/navigation";
import { Page, PageHeader } from "@/components/page-ui";
import { requireStaff } from "@/lib/auth";
import { UUID_RE } from "@/lib/action-utils";
import { maskPhone } from "@/lib/format";
import { dateIsoInZone, formatDayShort, formatTime } from "@/lib/time";
import type { WhatsAppConversation, WhatsAppMessage } from "@/lib/supabase/types";
import { ConversationView } from "./conversation-view";

export const metadata = { title: "Conversa" };

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const { supabase, barbershop } = await requireStaff();
  const tz = barbershop.timezone;

  // Pela sessão: a RLS só devolve conversas desta barbearia.
  const [{ data: conversation }, { data: messages }] = await Promise.all([
    supabase.from("whatsapp_conversations").select("*").eq("id", id).maybeSingle().throwOnError(),
    supabase
      .from("whatsapp_messages")
      .select("*")
      .eq("conversation_id", id)
      .order("created_at", { ascending: false })
      .limit(100).throwOnError(),
  ]);
  if (!conversation) notFound();
  const c = conversation as WhatsAppConversation;

  const phone = c.customer_phone
    ? maskPhone(c.customer_phone.startsWith("55") ? c.customer_phone.slice(2) : c.customer_phone)
    : null;

  // Rótulos de hora calculados aqui (servidor, no fuso da barbearia).
  const items = ((messages ?? []) as WhatsAppMessage[]).reverse().map((m) => {
    const d = formatDayShort(dateIsoInZone(new Date(m.created_at), tz));
    return {
      id: m.id,
      body: m.body,
      author: m.author,
      direction: m.direction,
      when: `${d.day}/${d.month} ${formatTime(m.created_at, tz)}`,
    };
  });

  return (
    <Page>
      <PageHeader
        back={{ href: "/admin/conversas", label: "Conversas" }}
        title={c.customer_name ?? phone ?? "Cliente do WhatsApp"}
        description={phone ?? "Número ainda não informado"}
      />
      <ConversationView
        conversationId={c.id}
        mode={c.mode}
        handoffReason={c.handoff_reason}
        messages={items}
      />
    </Page>
  );
}
