"use client";

import { Bell, BellOff, BellRing } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { subscribePush, testPush, unsubscribePush } from "./push-actions";

type State =
  | "carregando"
  | "sem-suporte"
  | "instalar-app" // iPhone: só funciona com o app na tela inicial
  | "bloqueado"
  | "desligado"
  | "ligado";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}

function isInstalled() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * Liga o aviso de pedido novo neste aparelho (Web Push). O navegador só pede
 * permissão depois do toque no botão. No iPhone exige o app instalado.
 */
export function PushSection({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<State>("carregando");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    async function detect() {
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) {
        if (!cancelled) setState(isIos() && !isInstalled() ? "instalar-app" : "sem-suporte");
        return;
      }
      if (Notification.permission === "denied") {
        if (!cancelled) setState("bloqueado");
        return;
      }
      try {
        const registration = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });
        const sub = await registration.pushManager.getSubscription();
        if (!cancelled) setState(sub ? "ligado" : "desligado");
      } catch {
        if (!cancelled) setState("sem-suporte");
      }
    }
    detect();
    return () => {
      cancelled = true;
    };
  }, []);

  function turnOn() {
    startTransition(async () => {
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setState(permission === "denied" ? "bloqueado" : "desligado");
          return;
        }
        const registration = await navigator.serviceWorker.ready;
        const sub = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
        const json = sub.toJSON();
        const result = await subscribePush(
          { endpoint: sub.endpoint, keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" } },
          navigator.userAgent,
        );
        if ("error" in result) {
          await sub.unsubscribe();
          toast.error(result.error);
          return;
        }
        setState("ligado");
        toast.success("Avisos ligados neste aparelho.");
      } catch {
        toast.error("Não foi possível ligar o aviso neste aparelho.");
      }
    });
  }

  function turnOff() {
    startTransition(async () => {
      try {
        const registration = await navigator.serviceWorker.ready;
        const sub = await registration.pushManager.getSubscription();
        if (sub) {
          await unsubscribePush(sub.endpoint);
          await sub.unsubscribe();
        }
        setState("desligado");
        toast.success("Avisos desligados neste aparelho.");
      } catch {
        toast.error("Não foi possível desligar o aviso agora.");
      }
    });
  }

  function test() {
    startTransition(async () => {
      const result = await testPush();
      if ("error" in result) toast.error(result.error);
      else toast.success("Aviso enviado. Olhe a tela de notificações.");
    });
  }

  return (
    <section className="space-y-2">
      <div>
        <h2 className="font-semibold">Avisos no celular</h2>
        <p className="text-xs text-muted-foreground">
          Receba um aviso quando entrar um pedido novo pelo seu link, mesmo com o app fechado. O dono também é avisado quando o robô do WhatsApp passa uma conversa para a equipe.
        </p>
      </div>
      <div className="space-y-3 rounded-xl border bg-card p-3">
        {state === "carregando" && <p className="text-sm text-muted-foreground">Verificando este aparelho...</p>}

        {state === "sem-suporte" && (
          <p className="text-sm text-muted-foreground">
            Este navegador não permite avisos. Abra o painel no Chrome (Android) ou instale o app na tela inicial.
          </p>
        )}

        {state === "instalar-app" && (
          <p className="text-sm text-muted-foreground">
            No iPhone, o aviso só funciona com o app instalado. Toque em Compartilhar (o quadrado com a seta) e
            depois em <strong>Adicionar à Tela de Início</strong>. Abra o Talco por esse ícone e volte aqui.
          </p>
        )}

        {state === "bloqueado" && (
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <BellOff className="mt-0.5 size-4 shrink-0" />
            <span>
              Os avisos estão bloqueados neste aparelho. Libere as notificações do Talco nas configurações do
              navegador e volte aqui.
            </span>
          </p>
        )}

        {state === "desligado" && (
          <Button className="h-11 w-full gap-1.5" onClick={turnOn} disabled={pending}>
            <Bell className="size-4" />
            {pending ? "Ligando..." : "Ativar avisos neste aparelho"}
          </Button>
        )}

        {state === "ligado" && (
          <>
            <p className="flex items-center gap-2 text-sm font-medium text-primary">
              <BellRing className="size-4" />
              Avisos ligados neste aparelho.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" className="h-11" onClick={test} disabled={pending}>
                Testar aviso
              </Button>
              <Button variant="outline" className="h-11" onClick={turnOff} disabled={pending}>
                Desligar
              </Button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
