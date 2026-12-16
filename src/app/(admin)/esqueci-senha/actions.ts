"use server";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { RATE_LIMITS, RATE_LIMIT_MESSAGE, allowRequest } from "@/lib/rate-limit";
import { getSiteUrl } from "@/lib/site-url";
import { HONEYPOT_FIELD, TURNSTILE_FIELD, verifyTurnstile } from "@/lib/turnstile";

export type ForgotState = { error: string | null; sent?: boolean; attempt?: number };

export async function requestPasswordReset(_prev: ForgotState, formData: FormData): Promise<ForgotState> {
  if (formData.get(HONEYPOT_FIELD)) return { error: null, sent: true };

  const email = z.string().trim().toLowerCase().email().safeParse(formData.get("email"));
  if (!email.success) return { error: "E-mail inválido.", attempt: Date.now() };
  if (!(await allowRequest(RATE_LIMITS.esqueciSenha))) return { error: RATE_LIMIT_MESSAGE, attempt: Date.now() };
  if (!(await verifyTurnstile(formData.get(TURNSTILE_FIELD)))) {
    return { error: "Não conseguimos confirmar que você não é um robô. Tente de novo.", attempt: Date.now() };
  }

  // Fluxo "implicit" de propósito (não o PKCE do client de cookies): o link do
  // e-mail costuma abrir em outro navegador (app de e-mail, fora do app da
  // barbearia), e o PKCE só funciona no mesmo navegador que fez o pedido.
  const supabase = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { flowType: "implicit", autoRefreshToken: false, persistSession: false } },
  );
  const { error } = await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${await getSiteUrl()}/nova-senha`,
  });
  // Mesma resposta com ou sem conta, para não revelar quem é cliente.
  if (error) console.error("[esqueci-senha] envio falhou:", error.message);
  return { error: null, sent: true };
}
