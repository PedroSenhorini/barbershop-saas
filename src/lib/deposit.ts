import { formatCurrency } from "@/lib/format";

/**
 * Sinal contra falta: só quem já faltou naquela barbearia paga, por Pix manual
 * (o cliente manda o comprovante e a equipe confirma no painel).
 */

export type DepositRuleInput = {
  /** Valor configurado pela barbearia; nulo ou 0 = recurso desligado. */
  depositAmount: number | null;
  pixKey: string | null;
  /** Faltas anteriores do mesmo telefone na mesma barbearia. */
  priorNoShows: number;
};

/** Valor do sinal (R$) a exigir neste agendamento, ou null quando não se exige. */
export function depositRequired(input: DepositRuleInput): number | null {
  const amount = Math.round(Number(input.depositAmount ?? 0) * 100) / 100;
  if (!(amount > 0)) return null;
  if (!input.pixKey?.trim()) return null;
  if (input.priorNoShows < 1) return null;
  return amount;
}

/** Mensagem do cliente para a barbearia, ao mandar o comprovante do sinal. */
export function depositWhatsAppMessage(a: { customerName: string; amount: number }): string {
  const firstName = a.customerName.trim().split(/\s+/)[0];
  return `Olá! Aqui é o ${firstName}. Fiz o Pix do sinal de ${formatCurrency(a.amount)} para garantir meu horário. Segue o comprovante.`;
}
