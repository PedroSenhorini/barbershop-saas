import { timingSafeEqual } from "node:crypto";
import { after, type NextRequest } from "next/server";
import { processWebhookEvent } from "@/lib/agent/inbound";
import { parseWebhook } from "@/lib/agent/webhook-payload";

/**
 * Webhook da Evolution API: uma chamada por evento (mensagem recebida,
 * conexão, QR). Responde 200 na hora e processa depois, com after(), para a
 * Evolution não reenviar por timeout enquanto a IA pensa.
 */

// Tempo para o agente terminar depois da resposta (IA + "digitando…").
export const maxDuration = 60;

function secretMatches(received: string | null) {
  const expected = process.env.EVOLUTION_WEBHOOK_SECRET;
  if (!expected || !received) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  if (!secretMatches(request.headers.get("x-webhook-secret"))) {
    return new Response("Unauthorized", { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: true, ignored: "corpo inválido" });
  }

  const event = parseWebhook(body);
  if (event.type === "ignore") return Response.json({ ok: true, ignored: event.reason });

  // Base dos links /h/<token> que o agente manda.
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin).replace(/\/$/, "");
  after(async () => {
    try {
      await processWebhookEvent(event, siteUrl);
    } catch (err) {
      console.error("[webhook] erro ao processar evento:", (err as Error).message);
    }
  });
  return Response.json({ ok: true });
}
