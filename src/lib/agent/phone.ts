import { onlyDigits } from "@/lib/format";

/**
 * Telefone e JID do WhatsApp. Três formatos convivem:
 * - JID do WhatsApp: "5511987654321@s.whatsapp.net" (número) ou
 *   "123456789@lid" (identidade nova, que esconde o número);
 * - telefone com DDI, só dígitos: "5511987654321" (conversas);
 * - telefone local, como o site grava em appointments: "11987654321".
 */

export type JidKind = "pn" | "lid" | "group" | "broadcast" | "other";

export function jidKind(jid: string): JidKind {
  const domain = jid.split("@")[1] ?? "";
  if (domain === "s.whatsapp.net" || domain === "c.us") return "pn";
  if (domain === "lid") return "lid";
  if (domain === "g.us") return "group";
  if (domain === "broadcast" || domain === "newsletter") return "broadcast";
  return "other";
}

/** Dígitos de um JID de número ("5511...@s.whatsapp.net" → "5511..."); senão null. */
export function phoneFromJid(jid: string | null | undefined): string | null {
  if (!jid || jidKind(jid) !== "pn") return null;
  // "5511987654321:12@s.whatsapp.net" (com dispositivo) também acontece.
  const digits = onlyDigits(jid.split("@")[0].split(":")[0]);
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

/**
 * Número digitado pelo cliente → só dígitos com DDI. Sem DDI e com 10/11
 * dígitos, assume Brasil. Inválido → null.
 */
export function normalizePhoneWithDdi(input: string): string | null {
  const digits = onlyDigits(input).replace(/^0+/, "");
  if (digits.length === 10 || digits.length === 11) return canonicalPhone(`55${digits}`);
  if (digits.length >= 12 && digits.length <= 15) return canonicalPhone(digits);
  return null;
}

/**
 * Com DDI → como o site grava (sem DDI). Celular brasileiro chega no JID sem
 * o 9 ("55 11 87654321"); devolvemos com o 9, igual ao que o cliente digita.
 * Número de fora do Brasil fica como veio.
 */
export function toLocalPhone(withDdi: string): string {
  const digits = onlyDigits(withDdi);
  if (!digits.startsWith("55") || (digits.length !== 12 && digits.length !== 13)) return digits;
  const local = digits.slice(2);
  // DDD + 8 dígitos começando em 6–9 é celular sem o 9 extra.
  if (local.length === 10 && /[6-9]/.test(local[2])) return `${local.slice(0, 2)}9${local.slice(2)}`;
  return local;
}

/**
 * Forma única de guardar o telefone da conversa (com DDI): para o Brasil,
 * sempre com o 9 do celular. Assim o mesmo cliente não vira duas conversas
 * quando um lado manda o número com 9 e o outro sem.
 */
export function canonicalPhone(withDdi: string): string {
  const digits = onlyDigits(withDdi);
  return digits.startsWith("55") && (digits.length === 12 || digits.length === 13)
    ? `55${toLocalPhone(digits)}`
    : digits;
}

/**
 * Formas do mesmo telefone local com e sem o 9 do celular. Usado para achar
 * os agendamentos do cliente, que podem ter sido gravados de um jeito ou de outro.
 */
export function phoneVariants(local: string): string[] {
  const d = onlyDigits(local);
  const out = new Set([d]);
  if (d.length === 11 && d[2] === "9" && /[6-9]/.test(d[3])) out.add(d.slice(0, 2) + d.slice(3));
  if (d.length === 10 && /[6-9]/.test(d[2])) out.add(`${d.slice(0, 2)}9${d.slice(2)}`);
  return [...out];
}

/** Os dois telefones são o mesmo número (tolerando o 9 do celular)? */
export function samePhone(a: string, b: string) {
  const va = phoneVariants(a);
  return phoneVariants(b).some((x) => va.includes(x));
}
