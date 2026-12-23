import { jidKind } from "@/lib/agent/phone";
import { typingDelayMs } from "@/lib/agent/limits";

/**
 * Cliente da Evolution API v2 (WhatsApp NÃO oficial, modo Baileys), hospedada
 * fora da Vercel (ver docs/whatsapp-agente.md). Uma instância por barbearia;
 * o nome da instância é o id da barbearia. Toda chamada tem timeout e devolve
 * { ok, data } | { ok: false, error } em vez de lançar.
 * Só no servidor: usa EVOLUTION_API_KEY. Nunca importe em Client Components.
 */

export type EvolutionResult<T> = { ok: true; data: T } | { ok: false; error: string; status?: number };

const DEFAULT_TIMEOUT_MS = 15_000;

export function evolutionConfigured() {
  return Boolean(process.env.EVOLUTION_API_URL && process.env.EVOLUTION_API_KEY);
}

async function call<T>(
  method: "GET" | "POST" | "DELETE",
  path: string,
  body?: unknown,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<EvolutionResult<T>> {
  const base = process.env.EVOLUTION_API_URL?.replace(/\/$/, "");
  const apiKey = process.env.EVOLUTION_API_KEY;
  if (!base || !apiKey) return { ok: false, error: "Evolution API não configurada (EVOLUTION_API_URL/KEY)." };

  try {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { apikey: apiKey, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }
    if (!res.ok) {
      const message =
        typeof json === "object" && json !== null && "response" in json
          ? JSON.stringify((json as { response: unknown }).response).slice(0, 300)
          : String(text).slice(0, 300);
      return { ok: false, error: `Evolution ${res.status}: ${message}`, status: res.status };
    }
    return { ok: true, data: json as T };
  } catch (err) {
    const name = (err as Error).name;
    return {
      ok: false,
      error: name === "TimeoutError" || name === "AbortError" ? "Evolution não respondeu a tempo." : `Falha ao falar com a Evolution: ${(err as Error).message}`,
    };
  }
}

/**
 * O servidor respondeu, mas não conhece esta barbearia (servidor novo ou vazio).
 * Confere o texto porque a Railway também devolve 404 quando o serviço está parado.
 */
export function instanceMissing(res: EvolutionResult<unknown>) {
  return !res.ok && res.status === 404 && res.error.includes("instance does not exist");
}

/** Endereço público do webhook (precisa ser acessível pela Evolution). */
export function webhookUrl(siteUrl: string) {
  return `${siteUrl.replace(/\/$/, "")}/api/whatsapp/webhook`;
}

const WEBHOOK_EVENTS = ["MESSAGES_UPSERT", "CONNECTION_UPDATE", "QRCODE_UPDATED"];

/** Cria a instância da barbearia já com o webhook e o header secreto. */
export function createInstance(barbershopId: string, siteUrl: string) {
  return call<{ instance?: { instanceName: string; status?: string } }>("POST", "/instance/create", {
    instanceName: barbershopId,
    integration: "WHATSAPP-BAILEYS",
    qrcode: true,
    // Não importar conversas antigas nem marcar como lida automaticamente.
    syncFullHistory: false,
    readMessages: false,
    groupsIgnore: true,
    webhook: {
      url: webhookUrl(siteUrl),
      byEvents: false,
      base64: false,
      headers: { "x-webhook-secret": process.env.EVOLUTION_WEBHOOK_SECRET ?? "" },
      events: WEBHOOK_EVENTS,
    },
  });
}

/** Reaponta o webhook (ex.: mudou o domínio do app). */
export function setWebhook(instance: string, siteUrl: string) {
  return call("POST", `/webhook/set/${encodeURIComponent(instance)}`, {
    webhook: {
      enabled: true,
      url: webhookUrl(siteUrl),
      byEvents: false,
      base64: false,
      headers: { "x-webhook-secret": process.env.EVOLUTION_WEBHOOK_SECRET ?? "" },
      events: WEBHOOK_EVENTS,
    },
  });
}

/** Pede um QR Code para conectar. `base64` já vem como data URL de imagem. */
export async function connect(instance: string): Promise<EvolutionResult<{ qrBase64: string | null; pairingCode: string | null }>> {
  const res = await call<{ base64?: string; code?: string; pairingCode?: string }>(
    "GET",
    `/instance/connect/${encodeURIComponent(instance)}`,
  );
  if (!res.ok) return res;
  const b64 = res.data?.base64 ?? null;
  return {
    ok: true,
    data: {
      qrBase64: b64 && !b64.startsWith("data:") ? `data:image/png;base64,${b64}` : b64,
      pairingCode: res.data?.pairingCode ?? null,
    },
  };
}

export type ConnectionState = "open" | "connecting" | "close";

export async function connectionState(instance: string, timeoutMs?: number): Promise<EvolutionResult<ConnectionState>> {
  const res = await call<{ instance?: { state?: string }; state?: string }>(
    "GET",
    `/instance/connectionState/${encodeURIComponent(instance)}`,
    undefined,
    timeoutMs,
  );
  if (!res.ok) return res;
  const state = res.data?.instance?.state ?? res.data?.state;
  return state === "open" || state === "connecting" ? { ok: true, data: state } : { ok: true, data: "close" };
}

/** Número conectado na instância (dígitos com DDI), se a Evolution informar. */
export async function connectedPhone(instance: string): Promise<string | null> {
  const res = await call<{ ownerJid?: string; name?: string }[]>(
    "GET",
    `/instance/fetchInstances?instanceName=${encodeURIComponent(instance)}`,
  );
  if (!res.ok || !Array.isArray(res.data)) return null;
  const jid = res.data[0]?.ownerJid ?? "";
  const digits = jid.split("@")[0].split(":")[0].replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

export function logout(instance: string) {
  return call("DELETE", `/instance/logout/${encodeURIComponent(instance)}`);
}

/** Remove a instância e o que a Evolution guardou dela (usado ao excluir a barbearia). */
export function deleteInstance(instance: string) {
  return call("DELETE", `/instance/delete/${encodeURIComponent(instance)}`);
}

/**
 * Destinatário no formato da Evolution: número só com dígitos, ou o JID
 * inteiro quando é @lid (responder exatamente para quem escreveu).
 */
function recipient(jidOrPhone: string) {
  if (jidOrPhone.includes("@")) return jidKind(jidOrPhone) === "pn" ? jidOrPhone.split("@")[0].split(":")[0] : jidOrPhone;
  return jidOrPhone.replace(/\D/g, "");
}

export function sendPresence(instance: string, to: string, delayMs: number, presence: "composing" | "paused" = "composing") {
  return call("POST", `/chat/sendPresence/${encodeURIComponent(instance)}`, {
    number: recipient(to),
    delay: delayMs,
    presence,
  });
}

/**
 * Envia texto com "digitando…" antes, por um tempo proporcional ao tamanho
 * (1,5 s a 6 s): parece gente e reduz o risco de bloqueio por automação.
 */
export async function sendText(instance: string, to: string, text: string) {
  const delay = typingDelayMs(text);
  const res = await call<{ key?: { id?: string } }>(
    "POST",
    `/message/sendText/${encodeURIComponent(instance)}`,
    // `delay` faz a própria Evolution mostrar "digitando…" antes de enviar.
    { number: recipient(to), text, delay, linkPreview: true },
    DEFAULT_TIMEOUT_MS + delay,
  );
  if (!res.ok) return res;
  return { ok: true as const, data: { externalId: res.data?.key?.id ?? null } };
}
