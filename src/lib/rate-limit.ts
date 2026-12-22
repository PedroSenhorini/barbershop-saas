import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Limite de pedidos por IP nos formulários públicos (sem login). O contador
 * fica no banco (função rate_limit_hit) porque o servidor é serverless: um
 * contador em memória não é compartilhado entre instâncias.
 *
 * Complementa o Turnstile e o campo-isca; não os substitui. Guarda só um hash
 * do IP, nunca o endereço.
 *
 * Falha aberta de propósito: se o banco não responder (ou a função ainda não
 * foi criada), o pedido passa. Um limite com defeito não pode impedir um
 * cliente de agendar.
 */

export type RateLimitRule = { scope: string; max: number; windowSeconds: number };

/** Regras por formulário. Valores folgados para uso legítimo (família no mesmo Wi-Fi). */
export const RATE_LIMITS = {
  agendar: { scope: "agendar", max: 12, windowSeconds: 10 * 60 },
  listaEspera: { scope: "lista-espera", max: 8, windowSeconds: 10 * 60 },
  cadastroCliente: { scope: "cadastro-cliente", max: 8, windowSeconds: 10 * 60 },
  cadastroBarbearia: { scope: "cadastro-barbearia", max: 5, windowSeconds: 60 * 60 },
  esqueciSenha: { scope: "esqueci-senha", max: 5, windowSeconds: 60 * 60 },
  reenviarConfirmacao: { scope: "reenviar-confirmacao", max: 5, windowSeconds: 60 * 60 },
  excluirConta: { scope: "excluir-conta", max: 5, windowSeconds: 60 * 60 },
} as const satisfies Record<string, RateLimitRule>;

export const RATE_LIMIT_MESSAGE = "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente de novo.";

/**
 * IP do cliente. Na Vercel, x-real-ip e o primeiro item de x-forwarded-for
 * vêm do próprio proxy, não do visitante. Sem nenhum dos dois (ex.: rodando
 * local), devolve null e o limite não se aplica.
 */
export function ipFromHeaders(h: { get(name: string): string | null }): string | null {
  const real = h.get("x-real-ip")?.trim();
  if (real) return real;
  const first = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return first || null;
}

/** Chave opaca: escopo + hash (do IP, do telefone…). O mesmo IP gera chaves diferentes por formulário. */
export function rateLimitKey(scope: string, subject: string): string {
  const hash = createHash("sha256").update(subject).digest("hex").slice(0, 32);
  return `${scope}:${hash}`;
}

/**
 * Conta mais um para `subject` na regra. Devolve "error" quando o contador não
 * responde: quem chama decide se deixa passar ou não.
 */
export async function hitRateLimit(rule: RateLimitRule, subject: string): Promise<"ok" | "blocked" | "error"> {
  try {
    const { data, error } = await createAdminClient().rpc("rate_limit_hit", {
      p_key: rateLimitKey(rule.scope, subject),
      p_window_seconds: rule.windowSeconds,
      p_max: rule.max,
    });
    if (error) {
      console.error(`[rate-limit] ${rule.scope} falhou:`, error.message);
      return "error";
    }
    return data === false ? "blocked" : "ok";
  } catch (e) {
    console.error(`[rate-limit] ${rule.scope}, erro inesperado:`, e);
    return "error";
  }
}

/** true = pode seguir; false = passou do limite. */
export async function allowRequest(rule: RateLimitRule): Promise<boolean> {
  try {
    const ip = ipFromHeaders(await headers());
    if (!ip) return true;
    return (await hitRateLimit(rule, ip)) !== "blocked";
  } catch (e) {
    console.error("[rate-limit] erro inesperado, liberando o pedido:", e);
    return true;
  }
}
