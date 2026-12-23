import {
  connect,
  connectedPhone,
  connectionState,
  createInstance,
  instanceMissing,
  logout,
  setWebhook,
} from "@/lib/evolution";
import { getConnection, updateConnection } from "@/lib/agent/store";
import { createAdminClient } from "@/lib/supabase/admin";
import type { WhatsAppStatus } from "@/lib/supabase/types";

/**
 * Ligar e desligar o WhatsApp de uma barbearia (usado por Ajustes, que já
 * conferiu o dono). Funciona também com um servidor novo e vazio e com o
 * servidor fora do ar.
 */

export type WhatsAppState = {
  status: WhatsAppStatus;
  phone: string | null;
  qr?: string | null;
  agentEnabled?: boolean;
  notice?: string;
};

export const SERVER_DOWN_MESSAGE =
  "O servidor do WhatsApp está fora do ar. Sua agenda continua normal: por enquanto, avise os clientes pelo seu WhatsApp.";

const STATE_TIMEOUT_MS = 8_000;

export async function markConnected(shopId: string, instance: string): Promise<WhatsAppState> {
  const current = await getConnection(shopId);
  const phone = (await connectedPhone(instance)) ?? current?.phone ?? null;
  await updateConnection(shopId, {
    status: "conectado",
    phone,
    connected_at: current?.status === "conectado" ? current.connected_at : new Date().toISOString(),
  });
  return { status: "conectado", phone };
}

export async function openConnection(shopId: string, siteUrl: string): Promise<WhatsAppState | { error: string }> {
  const existing = await getConnection(shopId);
  const instance = existing?.instance_name ?? shopId;

  const state = await connectionState(instance, STATE_TIMEOUT_MS);
  if (!state.ok && !instanceMissing(state)) {
    console.error("[whatsapp] conectar: servidor não responde:", state.error);
    return { error: SERVER_DOWN_MESSAGE };
  }
  if (!state.ok) {
    // Primeira vez, ou servidor novo que ainda não conhece esta barbearia.
    const created = await createInstance(instance, siteUrl);
    if (!created.ok && created.status !== 403 && created.status !== 409) return { error: created.error };
  } else {
    // Garante que o webhook aponta para este app (domínio pode ter mudado).
    const hooked = await setWebhook(instance, siteUrl);
    if (!hooked.ok) return { error: hooked.error };
  }

  if (!existing) {
    const { error } = await createAdminClient()
      .from("whatsapp_connections")
      .insert({ barbershop_id: shopId, instance_name: instance, status: "aguardando_qr" });
    if (error && error.code !== "23505") return { error: "Não foi possível salvar a conexão." };
  }
  if (state.ok && state.data === "open") return markConnected(shopId, instance);

  const qr = await connect(instance);
  if (!qr.ok) return { error: qr.error };
  await updateConnection(shopId, { status: "aguardando_qr" });
  return { status: "aguardando_qr", phone: null, qr: qr.data.qrBase64 };
}

/** Desconecta. Com o servidor fora do ar, desliga só do nosso lado e não prende o barbeiro. */
export async function closeConnection(shopId: string): Promise<WhatsAppState | { error: string }> {
  const connection = await getConnection(shopId);
  let serverDown = false;
  if (connection) {
    const before = await connectionState(connection.instance_name, STATE_TIMEOUT_MS);
    serverDown = !before.ok && !instanceMissing(before);
    const res = serverDown ? null : await logout(connection.instance_name);
    if (res && !res.ok) {
      // A Evolution recusa o logout de instância que não está conectada: 400
      // (nunca conectou) ou até 500 (no meio da reconexão). Em vez de tratar
      // cada código, confere o estado real: se não está aberta, já está
      // desconectada e só falta limpar aqui. Se ainda está aberta, o erro é de verdade.
      const after = await connectionState(connection.instance_name, STATE_TIMEOUT_MS);
      if (after.ok && after.data === "open") return { error: res.error };
      serverDown = !after.ok && !instanceMissing(after);
    }
  }
  await updateConnection(shopId, {
    status: "desconectado",
    phone: null,
    connected_at: null,
    // A sessão pode sobreviver no servidor e reabrir quando ele voltar: sem isto,
    // o agente voltaria a responder os clientes de quem mandou parar.
    ...(serverDown && { agent_enabled: false }),
  });
  return {
    status: "desconectado",
    phone: null,
    ...(serverDown && {
      agentEnabled: false,
      notice: "Desligado aqui. O servidor está fora do ar: para tirar o aparelho agora, use Aparelhos conectados no seu WhatsApp.",
    }),
  };
}
