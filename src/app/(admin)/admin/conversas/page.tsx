import Link from "next/link";
import { ChevronRight, MessagesSquare } from "lucide-react";
import { Page, PageHeader } from "@/components/page-ui";
import { requireStaff } from "@/lib/auth";
import { maskPhone } from "@/lib/format";
import { dateIsoInZone, formatDayShort, formatTime } from "@/lib/time";
import type { WhatsAppConversation, WhatsAppMessage } from "@/lib/supabase/types";

export const metadata = { title: "Conversas" };

function displayName(c: WhatsAppConversation) {
  if (c.customer_name) return c.customer_name;
  if (c.customer_phone) return maskPhone(c.customer_phone.startsWith("55") ? c.customer_phone.slice(2) : c.customer_phone);
  return "Cliente do WhatsApp";
}

export default async function ConversationsPage() {
  const { supabase, barbershop } = await requireStaff();
  const tz = barbershop.timezone;

  const [{ data: conversations }, { data: connection }] = await Promise.all([
    supabase
      .from("whatsapp_conversations")
      .select("*")
      .order("last_message_at", { ascending: false })
      .limit(100).throwOnError(),
    supabase.from("whatsapp_connections").select("status, agent_enabled").maybeSingle().throwOnError(),
  ]);
  const list = (conversations ?? []) as WhatsAppConversation[];

  // Última mensagem de cada conversa (uma consulta só).
  const { data: messages } = list.length
    ? await supabase
        .from("whatsapp_messages")
        .select("conversation_id, body, author, created_at")
        .in("conversation_id", list.map((c) => c.id))
        .order("created_at", { ascending: false })
        .limit(400).throwOnError()
    : { data: [] };
  const last = new Map<string, Pick<WhatsAppMessage, "body" | "author" | "created_at">>();
  for (const m of messages ?? []) if (!last.has(m.conversation_id)) last.set(m.conversation_id, m);

  const needYou = list.filter((c) => c.mode === "humano").length;

  return (
    <Page>
      <PageHeader
        title="Conversas"
        description={
          needYou > 0
            ? `${needYou} ${needYou === 1 ? "conversa precisa" : "conversas precisam"} de você.`
            : "O que o agente está conversando no WhatsApp."
        }
      />

      {(!connection || connection.status !== "conectado" || !connection.agent_enabled) && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {!connection || connection.status !== "conectado"
            ? "O WhatsApp não está conectado."
            : "O agente está desligado: as mensagens chegam aqui, mas ninguém responde sozinho."}{" "}
          <Link href="/admin/ajustes" className="font-medium underline">
            Ver em Ajustes
          </Link>
        </p>
      )}

      {list.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">
          <MessagesSquare className="mx-auto mb-2 size-8" />
          Nenhuma conversa ainda. Quando um cliente mandar mensagem no WhatsApp da barbearia, ela aparece aqui.
        </div>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {list.map((c) => {
            const m = last.get(c.id);
            const when = m?.created_at ?? c.last_message_at;
            const sameDay = dateIsoInZone(new Date(when), tz);
            const d = formatDayShort(sameDay);
            return (
              <li key={c.id}>
                <Link
                  href={`/admin/conversas/${c.id}`}
                  className="flex min-h-16 items-center gap-3 px-4 py-3 transition hover:bg-muted/50 active:opacity-80"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2">
                      <span className="truncate font-medium">{displayName(c)}</span>
                      {c.mode === "humano" && (
                        <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                          Precisa de você
                        </span>
                      )}
                    </p>
                    <p className="truncate text-sm text-muted-foreground">
                      {m ? `${m.author === "cliente" ? "" : m.author === "agente" ? "Agente: " : "Você: "}${m.body}` : "—"}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {d.day}/{d.month} {formatTime(when, tz)}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}
