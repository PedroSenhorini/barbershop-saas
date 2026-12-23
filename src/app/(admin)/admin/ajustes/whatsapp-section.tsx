"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Bot, Loader2, QrCode, TriangleAlert, Unplug } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { maskPhone } from "@/lib/format";
import type { WhatsAppStatus } from "@/lib/supabase/types";
import {
  connectWhatsApp,
  disconnectWhatsApp,
  pollWhatsApp,
  setAgentEnabled,
} from "./whatsapp-actions";
import type { WhatsAppState } from "@/lib/agent/connection-setup";

const STATUS_LABEL: Record<WhatsAppStatus, string> = {
  desconectado: "Desconectado",
  aguardando_qr: "Aguardando leitura do QR",
  conectado: "Conectado",
};

/** A cada quantas consultas (de 3 s) pede um QR novo: o do WhatsApp expira. */
const QR_REFRESH_EVERY = 7;

function localPhone(withDdi: string | null) {
  if (!withDdi) return null;
  return maskPhone(withDdi.startsWith("55") ? withDdi.slice(2) : withDdi);
}

/**
 * Ajustes → WhatsApp: conectar pelo QR, ver status, desconectar e ligar o
 * agente. Enquanto o QR está na tela, consulta o status a cada 3 s.
 */
export function WhatsAppSection({
  configured,
  serverDown,
  initial,
}: {
  configured: boolean;
  /** O servidor de envio está fora do ar: conectar agora não adianta. */
  serverDown: boolean;
  initial: { status: WhatsAppStatus; phone: string | null; agentEnabled: boolean };
}) {
  const [status, setStatus] = useState(initial.status);
  const [phone, setPhone] = useState(initial.phone);
  const [agentEnabled, setAgentEnabledState] = useState(initial.agentEnabled);
  const [qr, setQr] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const tick = useRef(0);

  function apply(result: WhatsAppState | { error: string }) {
    if ("error" in result) {
      toast.error(result.error);
      return;
    }
    setStatus(result.status);
    setPhone(result.phone);
    if (result.qr !== undefined) setQr(result.qr);
    if (result.agentEnabled !== undefined) setAgentEnabledState(result.agentEnabled);
    if (result.notice) toast.info(result.notice, { duration: 10_000 });
    if (result.status === "conectado") {
      setQr(null);
      toast.success("WhatsApp conectado!");
    }
  }

  // Com o QR na tela, confere a cada 3 s se já leram.
  const polling = status === "aguardando_qr" && qr !== null;
  useEffect(() => {
    if (!polling) return;
    const id = setInterval(async () => {
      tick.current += 1;
      const result = await pollWhatsApp(tick.current % QR_REFRESH_EVERY === 0);
      if ("error" in result) return; // falha momentânea: tenta no próximo ciclo
      setStatus(result.status);
      setPhone(result.phone);
      if (result.qr) setQr(result.qr);
      if (result.status === "conectado") {
        setQr(null);
        toast.success("WhatsApp conectado!");
      }
    }, 3_000);
    return () => clearInterval(id);
  }, [polling]);

  if (!configured) {
    return (
      <section className="space-y-2 rounded-xl border bg-card p-4">
        <h2 className="font-semibold">WhatsApp automático</h2>
        <p className="text-sm text-muted-foreground">
          Ainda não configurado neste servidor. Veja docs/whatsapp-agente.md (Evolution API e variáveis
          EVOLUTION_*).
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-xl border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">WhatsApp automático</h2>
          <p className="text-sm text-muted-foreground">
            Um assistente responde seus clientes, agenda, remarca e cancela pelo WhatsApp.
          </p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full px-2.5 py-1 text-xs font-medium",
            status === "conectado"
              ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200"
              : status === "aguardando_qr"
                ? "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200"
                : "bg-muted text-muted-foreground",
          )}
        >
          {STATUS_LABEL[status]}
        </span>
      </div>

      <div className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" />
        <div className="space-y-1">
          <p className="font-medium">Conexão não oficial: o WhatsApp pode bloquear o número.</p>
          <ul className="list-disc space-y-0.5 pl-4">
            <li>Use um número com histórico (não um chip novo).</li>
            <li>Não mande mensagem em massa nem para quem não pediu.</li>
            <li>Tenha um número reserva, se o atendimento depender dele.</li>
          </ul>
        </div>
      </div>

      {serverDown && status !== "conectado" && (
        <p className="rounded-lg border p-3 text-sm">
          <b>O servidor do WhatsApp está fora do ar.</b> Sua agenda continua normal. Até voltar, avise os clientes
          pelo seu WhatsApp. Quando voltar, a conexão religa sozinha.
        </p>
      )}

      {status === "conectado" ? (
        <div className="space-y-3">
          <p className="text-sm">
            Número conectado: <b>{localPhone(phone) ?? "—"}</b>
          </p>
          <label className="flex min-h-11 items-center justify-between gap-3 rounded-lg border p-3">
            <span className="flex items-center gap-2 text-sm">
              <Bot className="size-4" />
              <span>
                <span className="font-medium">Agente responde os clientes</span>
                <span className="block text-muted-foreground">
                  Desligado, as mensagens só ficam em Conversas.
                </span>
              </span>
            </span>
            <input
              type="checkbox"
              className="size-5 accent-primary"
              checked={agentEnabled}
              disabled={pending}
              onChange={(e) => {
                const next = e.target.checked;
                startTransition(async () => {
                  const result = await setAgentEnabled(next);
                  if ("error" in result) toast.error(result.error);
                  else {
                    setAgentEnabledState(next);
                    toast.success(next ? "Agente ligado" : "Agente desligado");
                  }
                });
              }}
            />
          </label>
          <Button
            variant="outline"
            className="h-11 w-full gap-1.5"
            disabled={pending}
            onClick={() => {
              if (!window.confirm("Desconectar o WhatsApp? O agente para de responder.")) return;
              startTransition(async () => apply(await disconnectWhatsApp()));
            }}
          >
            <Unplug className="size-4" />
            Desconectar
          </Button>
        </div>
      ) : qr ? (
        <div className="space-y-3 text-center">
          <p className="text-sm text-muted-foreground">
            No celular da barbearia: WhatsApp → <b>Aparelhos conectados</b> → <b>Conectar aparelho</b> e
            aponte para o código.
          </p>
          {/* QR em data URL vindo da Evolution: next/image não otimiza data URL. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR Code para conectar o WhatsApp" className="mx-auto size-64 rounded-lg bg-white p-2" />
          <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" />
            Esperando a leitura… o código se renova sozinho.
          </p>
        </div>
      ) : (
        <Button
          className="h-11 w-full gap-1.5"
          disabled={pending}
          onClick={() => startTransition(async () => apply(await connectWhatsApp()))}
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : <QrCode className="size-4" />}
          Conectar WhatsApp
        </Button>
      )}
    </section>
  );
}
