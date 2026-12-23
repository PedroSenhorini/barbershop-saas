/**
 * O que não pode depender de a IA lembrar: se apresentar na primeira resposta e
 * mandar o link da agenda, uma vez, junto com os horários. Se a IA já escreveu,
 * não repete. Pura: os testes conferem sem IA.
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
  const parts = [input.reply.trim()];
  if (input.firstContact && !/autom[áa]tic/i.test(input.reply)) {
    parts.unshift(`Aqui é o assistente automático da ${input.shopName}. Se preferir falar com uma pessoa, é só pedir.`);
  }
  const linkSent = [input.reply, ...input.sentBefore].some((t) => t.includes(input.bookingUrl));
  if (input.offeredSlots && !input.booked && !linkSent) {
    parts.push(`Se preferir, escolha o horário por aqui: ${input.bookingUrl}`);
  }
  return parts.join("\n\n");
}
