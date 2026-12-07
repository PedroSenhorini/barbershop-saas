"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bot, Loader2, Send, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ConversationMode, MessageAuthor } from "@/lib/supabase/types";
import { sendReply, setMode } from "../actions";

type Item = { id: string; body: string; author: MessageAuthor; direction: "in" | "out"; when: string };

const AUTHOR_LABEL: Record<MessageAuthor, string> = { cliente: "Cliente", agente: "Agente", barbeiro: "Equipe" };

/** Mensagens novas chegam pelo webhook; atualiza a tela a cada 5 s. */
const REFRESH_MS = 5_000;

export function ConversationView({
  conversationId,
  mode,
  handoffReason,
  messages,
}: {
  conversationId: string;
  mode: ConversationMode;
  handoffReason: string | null;
  messages: Item[];
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [pending, startTransition] = useTransition();
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = setInterval(() => router.refresh(), REFRESH_MS);
    return () => clearInterval(id);
  }, [router]);

  // Rola para a última mensagem quando chega uma nova.
  const lastId = messages.at(-1)?.id;
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [lastId]);

  function toggleMode() {
    const next: ConversationMode = mode === "agente" ? "humano" : "agente";
    startTransition(async () => {
      const result = await setMode(conversationId, next);
      if ("error" in result) toast.error(result.error);
      else toast.success(next === "humano" ? "Você assumiu a conversa" : "Conversa devolvida ao agente");
    });
  }

  function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    startTransition(async () => {
      const result = await sendReply(conversationId, body);
      if ("error" in result) toast.error(result.error);
      else setText("");
    });
  }

  return (
    <div className="space-y-4">
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3",
          mode === "humano" ? "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40" : "bg-card",
        )}
      >
        <p className="flex min-w-0 items-center gap-2 text-sm">
          {mode === "humano" ? <UserRound className="size-4 shrink-0" /> : <Bot className="size-4 shrink-0" />}
          <span>
            <span className="font-medium">{mode === "humano" ? "Você está atendendo" : "O agente está atendendo"}</span>
            {mode === "humano" && handoffReason && (
              <span className="block text-muted-foreground">Motivo: {handoffReason}</span>
            )}
          </span>
        </p>
        <Button variant={mode === "humano" ? "outline" : "default"} className="h-11" disabled={pending} onClick={toggleMode}>
          {mode === "humano" ? "Devolver ao agente" : "Assumir conversa"}
        </Button>
      </div>

      <ol className="space-y-2">
        {messages.length === 0 && (
          <li className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Sem mensagens.</li>
        )}
        {messages.map((m) => (
          <li key={m.id} className={cn("flex", m.direction === "out" ? "justify-end" : "justify-start")}>
            <div
              className={cn(
                "max-w-[85%] space-y-1 rounded-2xl px-3 py-2 text-sm",
                m.direction === "in" && "rounded-bl-sm border bg-card",
                m.author === "agente" && "rounded-br-sm bg-muted",
                m.author === "barbeiro" && "rounded-br-sm bg-primary text-primary-foreground",
              )}
            >
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
              <p className={cn("text-[11px]", m.author === "barbeiro" ? "opacity-70" : "text-muted-foreground")}>
                {AUTHOR_LABEL[m.author]} · {m.when}
              </p>
            </div>
          </li>
        ))}
      </ol>
      <div ref={bottom} />

      <form onSubmit={send} className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] flex items-end gap-2 rounded-xl border bg-background p-2 md:bottom-4">
        <label htmlFor="reply" className="sr-only">
          Responder
        </label>
        <textarea
          id="reply"
          rows={2}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={mode === "agente" ? "Responder (você assume a conversa)" : "Responder pelo WhatsApp"}
          className="min-h-11 flex-1 resize-none rounded-lg bg-transparent px-2 py-2 text-base outline-none md:text-sm"
          maxLength={3000}
        />
        <Button type="submit" size="icon-lg" aria-label="Enviar" disabled={pending || !text.trim()}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        </Button>
      </form>
    </div>
  );
}
