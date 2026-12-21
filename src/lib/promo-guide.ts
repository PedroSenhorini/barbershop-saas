/** Textos e links do guia "Onde colocar o seu link" (Divulgar). */

/** Limite de caracteres da bio do Instagram. */
export const BIO_LIMIT = 150;

/** Link de agendamento com a origem, para Relatórios mostrar de onde veio cada pedido. */
export function sourceLink(bookingUrl: string, source: string) {
  return `${bookingUrl}?origem=${source}`;
}

/**
 * Frase pronta para a bio do Instagram (o link vai no campo "Links", não no
 * texto). Corta o nome se for tão longo que estoura o limite.
 */
export function instagramBio(barbershopName: string) {
  const tail = " · Agende pelo celular pelo link abaixo 👇";
  const head = "✂️ ";
  const room = BIO_LIMIT - head.length - tail.length;
  const name = barbershopName.trim();
  const shown = name.length > room ? `${name.slice(0, Math.max(0, room - 1)).trimEnd()}…` : name;
  return `${head}${shown}${tail}`;
}
