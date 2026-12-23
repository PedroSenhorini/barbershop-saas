import type { WhatsAppMessage } from "@/lib/supabase/types";

export const FALLBACK_REPLY = "Já vou te responder, um instante 🙂";
export const HANDOFF_REPLY = "Vou chamar alguém da equipe pra te ajudar, já já te respondem 🙂";
export const MEDIA_REPLY =
  "Por aqui eu só consigo ler mensagens de texto 🙂 Já chamei alguém da equipe para te ajudar.";
const CANNED_REPLIES = [FALLBACK_REPLY, HANDOFF_REPLY, MEDIA_REPLY];

/** O agente ainda não se apresentou: os avisos prontos acima não dizem que ele é automático. */
export function isFirstContact(history: Pick<WhatsAppMessage, "author" | "body">[]): boolean {
  return !history.some((m) => m.author === "agente" && !CANNED_REPLIES.includes(m.body));
}

// Códigos que as ferramentas usam (appointment_id…). A IA às vezes copia um deles
// para o cliente. O (?<!/) preserva links.
const UUID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const LABELED_ID = `(?:\\b(?:\\w+_id|id|c[óo]digo)\\b[ \\t]*[:=]?[ \\t]*)?[\`"']?(?<!/)${UUID}[\`"']?`;
const ID_IN_PARENS = new RegExp(`[ \\t]*\\([ \\t]*${LABELED_ID}[ \\t]*\\)`, "gi");
const LOOSE_ID = new RegExp(`[ \\t]*[,;]?[ \\t]*${LABELED_ID}`, "gi");

/**
 * O que não pode depender de a IA lembrar: se apresentar na primeira resposta e
 * mandar o link da agenda, uma vez, junto com os horários. Se a IA já escreveu,
 * não repete. E tira os códigos internos que ela deixar escapar. Pura: os testes conferem sem IA.
 */
export function completeReply(input: {
  reply: string;
  shopName: string;
  bookingUrl: string;
  /** Primeira resposta do agente nesta conversa. */
  firstContact: boolean;
  /** Nesta resposta o agente consultou horários livres. */
  offeredSlots: boolean;
  /** Já agendou ou remarcou agora: o link da agenda só confundiria. */
  booked: boolean;
  /** Textos que a barbearia já mandou nesta conversa. */
  sentBefore: string[];
}): string {
  const parts = [input.reply.replace(ID_IN_PARENS, "").replace(LOOSE_ID, "").trim()];
  if (input.firstContact && !/autom[áa]tic/i.test(input.reply)) {
    parts.unshift(`Aqui é o assistente automático da ${input.shopName}. Se preferir falar com uma pessoa, é só pedir.`);
  }
  const linkSent = [input.reply, ...input.sentBefore].some((t) => t.includes(input.bookingUrl));
  if (input.offeredSlots && !input.booked && !linkSent) {
    parts.push(`Se preferir, escolha o horário por aqui: ${input.bookingUrl}`);
  }
  return parts.join("\n\n");
}
