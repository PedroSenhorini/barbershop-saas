import { canonicalPhone, jidKind, phoneFromJid } from "@/lib/agent/phone";

/**
 * Lê os eventos do webhook da Evolution API v2 (modo Baileys). Puro: recebe o
 * JSON e devolve um evento já classificado. O nome da instância vem do corpo,
 * mas a barbearia é sempre conferida no banco (whatsapp_connections).
 */

export type IncomingMessage = {
  externalId: string;
  /** Para quem responder (mantém @lid quando vier assim). */
  remoteJid: string;
  /** Número com DDI, quando conhecido (JID de número ou JID alternativo). */
  phone: string | null;
  pushName: string | null;
  kind: "text" | "media";
  text: string | null;
  /** Quando o cliente mandou (ms), se a Evolution informar. */
  sentAt: number | null;
};

export type WebhookEvent =
  | { type: "connection"; instance: string; state: "open" | "connecting" | "close"; phone: string | null }
  | { type: "qrcode"; instance: string }
  | { type: "message"; instance: string; message: IncomingMessage }
  | { type: "ignore"; instance: string | null; reason: string };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null;
const str = (v: unknown) => (typeof v === "string" && v ? v : null);

/** "MESSAGES_UPSERT" e "messages.upsert" são o mesmo evento. */
function normalizeEvent(name: unknown) {
  return typeof name === "string" ? name.toLowerCase().replace(/_/g, ".") : "";
}

const MEDIA_KEYS = [
  "imageMessage",
  "audioMessage",
  "videoMessage",
  "documentMessage",
  "documentWithCaptionMessage",
  "stickerMessage",
  "ptvMessage",
  "locationMessage",
  "liveLocationMessage",
  "contactMessage",
  "contactsArrayMessage",
];

/** Mensagens técnicas (apagar, editar, reação, enquete): nada a responder. */
const SILENT_KEYS = [
  "protocolMessage",
  "reactionMessage",
  "editedMessage",
  "pollUpdateMessage",
  "senderKeyDistributionMessage",
  "messageContextInfo",
];

/** Segundos em número, texto ou no formato { low, high } do protobuf. */
function sentAtMs(v: unknown): number | null {
  const seconds = Number(isObj(v) ? v.low : v);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null;
}

export function parseWebhook(body: unknown): WebhookEvent {
  if (!isObj(body)) return { type: "ignore", instance: null, reason: "corpo inválido" };
  const instance = str(body.instance) ?? (isObj(body.data) ? str(body.data.instance) : null);
  if (!instance) return { type: "ignore", instance: null, reason: "sem instância" };
  const event = normalizeEvent(body.event);
  const data = isObj(body.data) ? body.data : {};

  if (event === "connection.update") {
    const state = data.state;
    if (state !== "open" && state !== "connecting" && state !== "close") {
      return { type: "ignore", instance, reason: "estado desconhecido" };
    }
    return { type: "connection", instance, state, phone: phoneFromJid(str(data.wuid)) };
  }

  if (event === "qrcode.updated") return { type: "qrcode", instance };

  if (event !== "messages.upsert") return { type: "ignore", instance, reason: `evento ${event}` };

  // Algumas versões mandam a mensagem dentro de um array.
  const msg = Array.isArray(data.messages) && isObj(data.messages[0]) ? data.messages[0] : data;
  const key = isObj(msg.key) ? msg.key : {};
  const remoteJid = str(key.remoteJid);
  const externalId = str(key.id);
  if (!remoteJid || !externalId) return { type: "ignore", instance, reason: "sem remetente ou id" };
  if (key.fromMe === true) return { type: "ignore", instance, reason: "enviada pela própria conta" };

  const kind = jidKind(remoteJid);
  if (kind === "group") return { type: "ignore", instance, reason: "grupo" };
  if (kind === "broadcast" || remoteJid === "status@broadcast") return { type: "ignore", instance, reason: "status" };
  if (kind === "other") return { type: "ignore", instance, reason: "JID desconhecido" };

  // Contato @lid: o número real, quando a Evolution sabe, vem num campo alternativo.
  const rawPhone =
    phoneFromJid(remoteJid) ??
    phoneFromJid(str(key.remoteJidAlt)) ??
    phoneFromJid(str(key.senderPn)) ??
    phoneFromJid(str(msg.senderPn));
  const phone = rawPhone ? canonicalPhone(rawPhone) : null;

  const content = isObj(msg.message) ? msg.message : {};
  const extended = isObj(content.extendedTextMessage) ? content.extendedTextMessage : {};
  const text = str(content.conversation) ?? str(extended.text);
  const pushName = str(msg.pushName);
  const base = { externalId, remoteJid, phone, pushName, sentAt: sentAtMs(msg.messageTimestamp) };

  if (text && text.trim()) {
    return { type: "message", instance, message: { ...base, kind: "text", text: text.trim().slice(0, 4000) } };
  }
  if (MEDIA_KEYS.some((k) => k in content)) {
    return { type: "message", instance, message: { ...base, kind: "media", text: null } };
  }
  if (SILENT_KEYS.some((k) => k in content) || Object.keys(content).length === 0) {
    return { type: "ignore", instance, reason: "mensagem técnica" };
  }
  // Tipo novo que não conhecemos: trata como mídia (avisa e chama o barbeiro)
  // em vez de descartar.
  return { type: "message", instance, message: { ...base, kind: "media", text: null } };
}
