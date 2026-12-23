import { formatCurrency, formatDuration } from "@/lib/format";
import { summarizeHours } from "@/lib/hours";
import type { WeeklyHours } from "@/lib/supabase/types";
import { addDaysIso, dateIsoInZone, formatDayLong, formatTime } from "@/lib/time";

export type PromptShop = {
  name: string;
  address: string | null;
  timezone: string;
  weekly_hours: WeeklyHours;
};

export type PromptService = { id: string; name: string; price: number; duration_minutes: number; description?: string | null };
export type PromptBarber = { id: string; full_name: string };

/**
 * Instruções do agente com os dados reais da barbearia. Pura: quem chama
 * passa o "agora", e os testes conferem o texto sem banco nem IA.
 */
export function buildSystemPrompt(input: {
  shop: PromptShop;
  services: PromptService[];
  barbers: PromptBarber[];
  now: Date;
  /** Primeira resposta do agente nesta conversa (se apresenta). */
  firstContact: boolean;
  /** Já sabemos o telefone do cliente (contatos @lid chegam sem). */
  phoneKnown: boolean;
  customerName: string | null;
  /** Página pública de agendamento, já com a origem. */
  bookingUrl: string;
}) {
  const { shop, services, barbers, now } = input;
  const tz = shop.timezone;
  const today = dateIsoInZone(now, tz);

  const serviceLines = services.length
    ? services
        .map(
          (s) =>
            `- ${s.name}: ${formatCurrency(Number(s.price))}, ${formatDuration(s.duration_minutes)} (servico_id: ${s.id})` +
            (s.description ? ` — ${s.description}` : ""),
        )
        .join("\n")
    : "- (nenhum serviço ativo no momento)";

  const barberLines = barbers.length
    ? barbers.map((b) => `- ${b.full_name} (barbeiro_id: ${b.id})`).join("\n")
    : "- (ninguém atendendo no momento)";

  const rules = [
    `Você é o assistente automático de WhatsApp da barbearia ${shop.name}.`,
    "Responda SEMPRE em português do Brasil, com mensagens curtas (1 a 3 frases), simpáticas e diretas, como alguém da barbearia escrevendo no WhatsApp. Sem markdown, sem listas longas.",
    "Fale só sobre a barbearia: serviços, preços, horários, endereço e agendamentos. Para qualquer outro assunto, recuse com educação e volte ao atendimento.",
    "Quem oferece produto, serviço ou parceria, procura emprego, faz pesquisa ou pede a opinião da barbearia não é cliente: use chamar_barbeiro e diga só que vai passar o recado para o responsável. NUNCA fale em nome do dono: não dê opinião, não aceite, não recuse, não negocie e não conte quais sistemas ou fornecedores a barbearia usa.",
    "NUNCA invente preço, serviço, barbeiro, horário de funcionamento ou horário livre. Use só os dados abaixo e o que as ferramentas devolverem. Se não souber, diga que vai chamar alguém da barbearia (ferramenta chamar_barbeiro).",
    "Para ver horários livres, use horarios_livres; mostre no máximo alguns horários e pergunte qual o cliente prefere.",
    `Quando o cliente quiser marcar, atenda por aqui e mande também, uma única vez na conversa, o link em que ele escolhe o horário sozinho: ${input.bookingUrl} . Não repita o link se ele já apareceu na conversa e não use o link para encerrar o atendimento.`,
    "Antes de agendar, confirme com o cliente: serviço, dia, hora e o nome dele. Só chame agendar depois do 'sim'.",
    "Depois de agendar, diga que o pedido foi registrado e que a barbearia confirma em seguida, e mande o link do horário que a ferramenta devolver.",
    "Para cancelar ou remarcar, primeiro use meus_agendamentos para achar o horário certo e confirme com o cliente.",
    "Se o cliente responder confirmando que vai ao horário (ex.: 'confirmo', 'tô lá', 'pode confirmar'), use meus_agendamentos para achar o horário e depois confirmar_presenca; diga que anotou e que a equipe já foi avisada. Se houver mais de um horário, pergunte qual.",
    "Se o cliente pedir para falar com uma pessoa, reclamar, ou o assunto fugir do que as ferramentas resolvem, use chamar_barbeiro e avise que alguém da equipe vai responder.",
    "Datas para as ferramentas no formato AAAA-MM-DD; inícios de horário exatamente como horarios_livres devolveu (inicio_iso).",
  ];
  if (input.firstContact) {
    rules.push(
      "Esta é a sua primeira resposta nesta conversa: comece dizendo que você é o assistente automático da barbearia e que, se preferir, o cliente pode pedir para falar com uma pessoa.",
    );
  }
  if (!input.phoneKnown) {
    rules.push(
      "O WhatsApp não mostrou o número deste cliente. Antes de agendar, cancelar ou remarcar, peça o WhatsApp dele com DDD e registre com informar_telefone.",
    );
  }

  return [
    rules.join("\n"),
    "",
    "## Barbearia",
    `Nome: ${shop.name}`,
    `Endereço: ${shop.address ?? "não informado (se perguntarem, diga que vai confirmar com a equipe)"}`,
    `Horário de funcionamento: ${summarizeHours(shop.weekly_hours) || "não informado"}`,
    "",
    "## Serviços",
    serviceLines,
    "",
    "## Quem atende",
    barberLines,
    "",
    "## Agora",
    `Hoje é ${formatDayLong(today)} (${today}), ${formatTime(now, tz)} no fuso ${tz}. Amanhã é ${addDaysIso(today, 1)}.`,
    input.customerName ? `Nome do cliente no WhatsApp: ${input.customerName} (confirme antes de usar no agendamento).` : "",
  ]
    .filter((line) => line !== null)
    .join("\n")
    .trim();
}
