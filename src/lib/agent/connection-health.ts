import { connectionState, evolutionConfigured, instanceMissing } from "@/lib/evolution";
import { getConnection, markConnectionDown, updateConnection } from "@/lib/agent/store";
import type { LostNotice, WhatsAppProblem } from "@/lib/push";
import { notifyWhatsAppDown } from "@/lib/push-send";
import type { WhatsAppConnection } from "@/lib/supabase/types";

/**
 * O servidor do WhatsApp (Evolution) pode cair sem avisar: morto, ele não manda
 * o evento de desconexão e o banco seguiria dizendo "conectado". Aqui o próprio
 * sistema confere: marca a queda (o painel volta para o envio de 1 toque), avisa
 * o dono e, quando o servidor volta, religa sozinho.
 */

const PAGE_TIMEOUT_MS = 3_000;
const CHECK_TIMEOUT_MS = 6_000;
/** Um soluço de rede não é queda: fora de uma falha de envio, confere duas vezes. */
const RECHECK_MS = 5_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * null = pronto para enviar. "aparelho" = o servidor responde, mas o WhatsApp da
 * barbearia não está ligado nele (ler o QR resolve). "servidor" = fora do ar (o
 * barbeiro não tem o que fazer além de enviar à mão).
 */
export async function findProblem(instance: string, timeoutMs = CHECK_TIMEOUT_MS): Promise<WhatsAppProblem | null> {
  const state = await connectionState(instance, timeoutMs);
  if (state.ok) return state.data === "open" ? null : "aparelho";
  return instanceMissing(state) ? "aparelho" : "servidor";
}

/**
 * Se estava caída, confere se já voltou e religa. Quem saiu de propósito em
 * Ajustes (connected_at vazio) continua desconectado.
 */
export async function refreshConnection(
  connection: WhatsAppConnection,
  timeoutMs = PAGE_TIMEOUT_MS,
): Promise<{ connection: WhatsAppConnection; problem: WhatsAppProblem | null }> {
  if (connection.status === "conectado" || !connection.connected_at || !evolutionConfigured()) {
    return { connection, problem: null };
  }
  const problem = await findProblem(connection.instance_name, timeoutMs);
  if (problem) return { connection, problem };
  await updateConnection(connection.barbershop_id, { status: "conectado" });
  return { connection: { ...connection, status: "conectado" }, problem: null };
}

/**
 * Um envio falhou: foi este número ou caiu tudo? Só marca a queda se o servidor
 * confirmar. `lost` é o cliente que ficou sem a mensagem: o dono sempre sabe quem.
 */
export async function reportSendFailure(shopId: string, instance: string, lost?: LostNotice): Promise<void> {
  // Sem as variáveis (ex.: rodando no computador) a falha não diz nada sobre o servidor.
  if (!evolutionConfigured()) return;
  try {
    const problem = await findProblem(instance);
    if (!problem) return;
    const justFell = await markConnectionDown(shopId);
    if (justFell || lost) notifyWhatsAppDown(shopId, problem, lost);
  } catch (err) {
    console.error("[whatsapp] falha ao registrar a queda:", (err as Error).message);
  }
}

/** Ronda ao abrir o painel (depois da resposta): acha a queda mesmo sem nenhum envio. */
export async function watchConnection(connection: WhatsAppConnection): Promise<void> {
  if (connection.status !== "conectado" || !evolutionConfigured()) return;
  try {
    if (!(await findProblem(connection.instance_name))) return;
    await sleep(RECHECK_MS);
    const problem = await findProblem(connection.instance_name);
    if (problem && (await markConnectionDown(connection.barbershop_id))) {
      notifyWhatsAppDown(connection.barbershop_id, problem);
    }
  } catch (err) {
    console.error("[whatsapp] falha na ronda:", (err as Error).message);
  }
}

/**
 * Confere na hora se dá para avisar o cliente sozinho, para o barbeiro saber
 * antes de guardar o celular. false = ele precisa mandar a mensagem à mão.
 */
export async function canNotifyAutomatically(shopId: string): Promise<boolean> {
  const connection = await getConnection(shopId);
  if (!connection) return false;
  if (connection.status !== "conectado") return (await refreshConnection(connection)).connection.status === "conectado";
  if (!evolutionConfigured()) return false;
  const problem = await findProblem(connection.instance_name);
  if (!problem) return true;
  if (await markConnectionDown(shopId)) notifyWhatsAppDown(shopId, problem);
  return false;
}
