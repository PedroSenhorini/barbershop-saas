"use server";

import { revalidatePath } from "next/cache";
import { staffAction } from "@/lib/action-utils";
import {
  connect,
  connectedPhone,
  connectionState,
  createInstance,
  evolutionConfigured,
  logout,
  setWebhook,
} from "@/lib/evolution";
import { getConnection, updateConnection } from "@/lib/agent/store";
import { getSiteUrl } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";
import type { WhatsAppStatus } from "@/lib/supabase/types";

/**
 * Conexão do WhatsApp da barbearia (Ajustes → WhatsApp). Só o dono. As
 * tabelas não aceitam escrita da sessão: conferimos o dono e gravamos pela
 * service role.
 */

const NOT_CONFIGURED = { error: "O WhatsApp automático ainda não foi configurado no servidor (Evolution API)." };

export type WhatsAppState = { status: WhatsAppStatus; phone: string | null; qr?: string | null };

export async function connectWhatsApp(): Promise<WhatsAppState | { error: string }> {
  const { error, ctx } = await staffAction(true);
  if (!ctx) return { error };
  if (!evolutionConfigured()) return NOT_CONFIGURED;

  const shopId = ctx.barbershop.id;
  const siteUrl = await getSiteUrl();
  let connection = await getConnection(shopId);

  if (!connection) {
    const created = await createInstance(shopId, siteUrl);
    if (!created.ok) {
      // Instância já existe na Evolution (ex.: banco recriado): só reaponta o webhook.
      if (created.status !== 403 && created.status !== 409) return { error: created.error };
      const hooked = await setWebhook(shopId, siteUrl);
      if (!hooked.ok) return { error: hooked.error };
    }
    const { error: insertError } = await createAdminClient()
      .from("whatsapp_connections")
      .insert({ barbershop_id: shopId, instance_name: shopId, status: "aguardando_qr" });
    if (insertError && insertError.code !== "23505") return { error: "Não foi possível salvar a conexão." };
    connection = await getConnection(shopId);
  } else {
    // Garante que o webhook aponta para este app (domínio pode ter mudado).
    await setWebhook(connection.instance_name, siteUrl);
  }
  if (!connection) return { error: "Não foi possível salvar a conexão." };

  const state = await connectionState(connection.instance_name);
  if (state.ok && state.data === "open") return markConnected(shopId, connection.instance_name);

  const qr = await connect(connection.instance_name);
  if (!qr.ok) return { error: qr.error };
  await updateConnection(shopId, { status: "aguardando_qr" });
  revalidatePath("/admin/ajustes");
  return { status: "aguardando_qr", phone: null, qr: qr.data.qrBase64 };
}

async function markConnected(shopId: string, instance: string): Promise<WhatsAppState> {
  const current = await getConnection(shopId);
  const phone = (await connectedPhone(instance)) ?? current?.phone ?? null;
  await updateConnection(shopId, {
    status: "conectado",
    phone,
    connected_at: current?.status === "conectado" ? current.connected_at : new Date().toISOString(),
  });
  revalidatePath("/admin/ajustes");
  return { status: "conectado", phone };
}

/** Consulta o estado (a tela chama a cada 3 s). Com `newQr`, traz um QR novo. */
export async function pollWhatsApp(newQr: boolean): Promise<WhatsAppState | { error: string }> {
  const { error, ctx } = await staffAction(true);
  if (!ctx) return { error };
  if (!evolutionConfigured()) return NOT_CONFIGURED;
  const connection = await getConnection(ctx.barbershop.id);
  if (!connection) return { status: "desconectado", phone: null };

  const state = await connectionState(connection.instance_name);
  if (!state.ok) return { error: state.error };
  if (state.data === "open") return markConnected(ctx.barbershop.id, connection.instance_name);
  if (!newQr) return { status: "aguardando_qr", phone: null };

  const qr = await connect(connection.instance_name);
  return qr.ok ? { status: "aguardando_qr", phone: null, qr: qr.data.qrBase64 } : { error: qr.error };
}

export async function disconnectWhatsApp(): Promise<WhatsAppState | { error: string }> {
  const { error, ctx } = await staffAction(true);
  if (!ctx) return { error };
  const connection = await getConnection(ctx.barbershop.id);
  if (connection && evolutionConfigured()) {
    const res = await logout(connection.instance_name);
    if (!res.ok) {
      // A Evolution recusa o logout de instância que não está conectada: 400
      // (nunca conectou) ou até 500 (no meio da reconexão). Em vez de tratar
      // cada código, confere o estado real: se não está aberta, já está
      // desconectada e só falta limpar aqui. Se ainda está aberta, o erro é de verdade.
      const state = await connectionState(connection.instance_name);
      const stillOpen = state.ok && state.data === "open";
      const unreachable = !state.ok && res.status === undefined;
      if (stillOpen || unreachable) return { error: res.error };
    }
  }
  await updateConnection(ctx.barbershop.id, { status: "desconectado", phone: null, connected_at: null });
  revalidatePath("/admin/ajustes");
  return { status: "desconectado", phone: null };
}

export async function setAgentEnabled(enabled: boolean): Promise<{ ok: true } | { error: string }> {
  const { error, ctx } = await staffAction(true);
  if (!ctx) return { error };
  const connection = await getConnection(ctx.barbershop.id);
  if (!connection) return { error: "Conecte o WhatsApp primeiro." };
  await updateConnection(ctx.barbershop.id, { agent_enabled: enabled });
  revalidatePath("/admin/ajustes");
  revalidatePath("/admin/conversas");
  return { ok: true };
}
