import { connectedPhone } from "@/lib/evolution";
import { refreshConnection } from "@/lib/agent/connection-health";
import { handOff } from "@/lib/agent/handoff";
import { decideInbound, isStaleMessage } from "@/lib/agent/limits";
import { MEDIA_REPLY } from "@/lib/agent/complete-reply";
import { replyToConversation, sendAndRecord } from "@/lib/agent/run";
import {
  getConnectionByInstance,
  insertMessage,
  markConnectionDown,
  updateConnection,
  updateConversation,
  upsertConversation,
} from "@/lib/agent/store";
import { notifyWhatsAppDown } from "@/lib/push-send";
import type { WebhookEvent } from "@/lib/agent/webhook-payload";

/**
 * Trata um evento do webhook, já depois da resposta 200 (roda em after()).
 * A barbearia vem SEMPRE do nome da instância conferido no banco.
 */
export async function processWebhookEvent(event: WebhookEvent, siteUrl: string) {
  if (event.type === "ignore" || !event.instance) return;
  const known = await getConnectionByInstance(event.instance);
  if (!known) {
    console.warn(`[webhook] instância desconhecida: ${event.instance}`);
    return;
  }
  // Mensagem chegando de uma conexão dada como caída: confere e religa.
  const connection = event.type === "message" ? (await refreshConnection(known)).connection : known;
  const shopId = connection.barbershop_id;

  if (event.type === "connection") {
    if (event.state === "open") {
      const phone = event.phone ?? (await connectedPhone(connection.instance_name));
      await updateConnection(shopId, {
        status: "conectado",
        phone: phone ?? connection.phone,
        connected_at: connection.status === "conectado" ? connection.connected_at : new Date().toISOString(),
      });
    } else if (event.state === "close") {
      // Só avisa na queda (estava conectado): "close" repetido não gera aviso repetido.
      const justFell = await markConnectionDown(shopId);
      if (!justFell) await updateConnection(shopId, { status: "desconectado" });
      else {
        // Espera e relê: sair de propósito (Ajustes limpa connected_at) ou voltar
        // a conectar logo em seguida não é queda.
        await new Promise((r) => setTimeout(r, 5_000));
        const now = await getConnectionByInstance(event.instance);
        if (now && now.connected_at && now.status !== "conectado") notifyWhatsAppDown(shopId, "aparelho");
      }
    }
    return;
  }

  if (event.type === "qrcode") {
    if (connection.status !== "conectado") await updateConnection(shopId, { status: "aguardando_qr" });
    return;
  }

  const msg = event.message;
  const conversation = await upsertConversation(shopId, {
    remoteJid: msg.remoteJid,
    phone: msg.phone,
    pushName: msg.pushName,
  });
  if (!conversation) return;

  const saved = await insertMessage({
    conversation,
    direction: "in",
    author: "cliente",
    body: msg.kind === "text" && msg.text ? msg.text : "[mídia: áudio, imagem ou arquivo]",
    externalId: msg.externalId,
  });

  const decision = decideInbound({
    duplicate: saved.duplicate,
    kind: msg.kind,
    agentEnabled: connection.agent_enabled && connection.status === "conectado",
    mode: conversation.mode,
    mediaNoticeSent: conversation.media_notice_sent,
    stale: isStaleMessage(msg.sentAt, Date.now()),
  });

  if (decision === "aviso_midia") {
    await updateConversation(conversation.id, { media_notice_sent: true });
    await sendAndRecord(connection.instance_name, conversation, MEDIA_REPLY, "agente");
    await handOff(conversation, "Cliente mandou áudio, imagem ou arquivo");
    return;
  }
  if (decision === "responder" && !saved.duplicate) {
    await replyToConversation({ conversationId: conversation.id, triggerMessageId: saved.message.id, siteUrl });
  }
}
