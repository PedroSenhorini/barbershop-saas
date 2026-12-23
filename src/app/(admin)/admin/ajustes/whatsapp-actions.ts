"use server";

import { revalidatePath } from "next/cache";
import { staffAction } from "@/lib/action-utils";
import { connect, connectionState, evolutionConfigured } from "@/lib/evolution";
import {
  closeConnection,
  markConnected,
  openConnection,
  SERVER_DOWN_MESSAGE,
  type WhatsAppState,
} from "@/lib/agent/connection-setup";
import { getConnection, updateConnection } from "@/lib/agent/store";
import { getSiteUrl } from "@/lib/site-url";

/**
 * Conexão do WhatsApp da barbearia (Ajustes → WhatsApp). Só o dono. As
 * tabelas não aceitam escrita da sessão: conferimos o dono e gravamos pela
 * service role.
 */

const NOT_CONFIGURED = { error: "O WhatsApp automático ainda não foi configurado no servidor (Evolution API)." };

export async function connectWhatsApp(): Promise<WhatsAppState | { error: string }> {
  const { error, ctx } = await staffAction(true);
  if (!ctx) return { error };
  if (!evolutionConfigured()) return NOT_CONFIGURED;
  const result = await openConnection(ctx.barbershop.id, await getSiteUrl());
  revalidatePath("/admin/ajustes");
  return result;
}

/** Consulta o estado (a tela chama a cada 3 s). Com `newQr`, traz um QR novo. */
export async function pollWhatsApp(newQr: boolean): Promise<WhatsAppState | { error: string }> {
  const { error, ctx } = await staffAction(true);
  if (!ctx) return { error };
  if (!evolutionConfigured()) return NOT_CONFIGURED;
  const connection = await getConnection(ctx.barbershop.id);
  if (!connection) return { status: "desconectado", phone: null };

  const state = await connectionState(connection.instance_name);
  if (!state.ok) return { error: SERVER_DOWN_MESSAGE };
  if (state.data === "open") {
    const connected = await markConnected(ctx.barbershop.id, connection.instance_name);
    revalidatePath("/admin/ajustes");
    return connected;
  }
  if (!newQr) return { status: "aguardando_qr", phone: null };

  const qr = await connect(connection.instance_name);
  return qr.ok ? { status: "aguardando_qr", phone: null, qr: qr.data.qrBase64 } : { error: qr.error };
}

export async function disconnectWhatsApp(): Promise<WhatsAppState | { error: string }> {
  const { error, ctx } = await staffAction(true);
  if (!ctx) return { error };
  if (!evolutionConfigured()) return NOT_CONFIGURED;
  const result = await closeConnection(ctx.barbershop.id);
  revalidatePath("/admin/ajustes");
  revalidatePath("/admin");
  return result;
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
