"use server";

import { staffAction } from "@/lib/action-utils";
import { sendTestPush } from "@/lib/push-send";
import { createAdminClient } from "@/lib/supabase/admin";

type Result = { ok: true } | { error: string };

export type PushSubscriptionInput = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

function valid(sub: PushSubscriptionInput): boolean {
  return (
    typeof sub?.endpoint === "string" &&
    sub.endpoint.startsWith("https://") &&
    sub.endpoint.length <= 2048 &&
    typeof sub.keys?.p256dh === "string" &&
    sub.keys.p256dh.length > 0 &&
    sub.keys.p256dh.length <= 256 &&
    typeof sub.keys?.auth === "string" &&
    sub.keys.auth.length > 0 &&
    sub.keys.auth.length <= 256
  );
}

/** Liga o aviso neste aparelho. Quem é dono da inscrição vem da sessão, nunca do cliente. */
export async function subscribePush(sub: PushSubscriptionInput, userAgent: string): Promise<Result> {
  const { error, ctx } = await staffAction();
  if (error || !ctx) return { error: error ?? "Sua sessão expirou. Entre de novo." };
  if (!valid(sub)) return { error: "Não foi possível ligar o aviso neste aparelho." };

  // Service role: se o mesmo aparelho já estava ligado para outra conta (celular
  // compartilhado), a inscrição passa para quem entrou agora.
  const { error: dbError } = await createAdminClient()
    .from("push_subscriptions")
    .upsert(
      {
        user_id: ctx.profile.id,
        barbershop_id: ctx.barbershop.id,
        endpoint: sub.endpoint,
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth,
        user_agent: userAgent.slice(0, 300),
      },
      { onConflict: "endpoint" },
    );
  if (dbError) return { error: "Não foi possível ligar o aviso agora. Tente de novo." };
  return { ok: true };
}

/** Desliga o aviso neste aparelho. */
export async function unsubscribePush(endpoint: string): Promise<Result> {
  const { error, ctx } = await staffAction();
  if (error || !ctx) return { error: error ?? "Sua sessão expirou. Entre de novo." };
  // A policy do banco já limita a apagar só os aparelhos da própria pessoa.
  const { error: dbError } = await ctx.supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  if (dbError) return { error: "Não foi possível desligar o aviso agora. Tente de novo." };
  return { ok: true };
}

/** Manda um aviso de teste para os aparelhos da própria pessoa. */
export async function testPush(): Promise<Result> {
  const { error, ctx } = await staffAction();
  if (error || !ctx) return { error: error ?? "Sua sessão expirou. Entre de novo." };
  try {
    const sent = await sendTestPush(ctx.profile.id);
    if (sent === 0) return { error: "Nenhum aparelho recebeu. Desligue e ligue o aviso de novo." };
    return { ok: true };
  } catch {
    return { error: "Não foi possível enviar o teste agora. Tente de novo." };
  }
}
