/**
 * Arquivo de calendário (.ics, RFC 5545) de um agendamento: o cliente toca e o
 * horário entra na agenda do celular, com um alarme uma hora antes. Horários em
 * UTC (sufixo Z), então não precisa de definição de fuso dentro do arquivo.
 */

/** Escapa o texto de um campo: barra, ponto e vírgula, vírgula e quebra de linha. */
export function icsEscape(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Linhas passam de 75 bytes quebradas com CRLF + espaço, sem partir um caractere no meio. */
export function foldLine(line: string): string {
  const limit = 75;
  if (Buffer.byteLength(line) <= limit) return line;
  const parts: string[] = [];
  let current = "";
  let bytes = 0;
  // Da segunda linha em diante o espaço inicial também conta nos 75 bytes.
  let max = limit;
  for (const ch of line) {
    const size = Buffer.byteLength(ch);
    if (bytes + size > max) {
      parts.push(current);
      current = " " + ch;
      bytes = 1 + size;
      max = limit;
    } else {
      current += ch;
      bytes += size;
    }
  }
  parts.push(current);
  return parts.join("\r\n");
}

function utc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export type IcsEvent = {
  /** Identificador estável: salvar de novo atualiza o mesmo evento. */
  uid: string;
  startsAt: Date;
  endsAt: Date;
  summary: string;
  location?: string | null;
  description?: string | null;
  url?: string | null;
  now?: Date;
};

export function buildIcs(event: IcsEvent): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Talco//Agenda//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.uid}`,
    `DTSTAMP:${utc(event.now ?? new Date())}`,
    `DTSTART:${utc(event.startsAt)}`,
    `DTEND:${utc(event.endsAt)}`,
    `SUMMARY:${icsEscape(event.summary)}`,
  ];
  if (event.location) lines.push(`LOCATION:${icsEscape(event.location)}`);
  if (event.description) lines.push(`DESCRIPTION:${icsEscape(event.description)}`);
  if (event.url) lines.push(`URL:${event.url}`);
  lines.push(
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Seu horário é daqui a uma hora",
    "TRIGGER:-PT1H",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  );
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
