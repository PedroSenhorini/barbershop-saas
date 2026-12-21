/**
 * Faltas: quanto a barbearia perde e se o lembrete ajuda. Tudo puro (sem banco)
 * para dar para testar; a tela Relatórios busca as linhas e passa para cá.
 *
 * Só entram atendimentos que já acabaram (finalizado ou faltou): agendamento
 * futuro ou cancelado não diz nada sobre falta.
 */

/** Atendimentos que já acabaram, por lado, para a comparação valer alguma coisa. */
export const MIN_SAMPLE = 10;

export type NoShowRow = {
  /** Mês do horário no fuso da barbearia ("AAAA-MM"). */
  month: string;
  status: string;
  /** Recebeu algum lembrete (da véspera ou do dia), automático ou pela fila. */
  reminded: boolean;
  /** Preço do serviço agendado (R$), para estimar o que a falta custou. */
  price: number;
};

export type NoShowStats = {
  /** Atendimentos que já acabaram (finalizado + faltou). */
  total: number;
  missed: number;
  /** Porcentagem de faltas com uma casa decimal; null quando não há base. */
  rate: number | null;
  /** Soma do preço dos serviços de quem faltou. */
  lost: number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function noShowStats(rows: NoShowRow[]): NoShowStats {
  let total = 0;
  let missed = 0;
  let lost = 0;
  for (const r of rows) {
    if (r.status !== "finalizado" && r.status !== "faltou") continue;
    total += 1;
    if (r.status === "faltou") {
      missed += 1;
      lost += r.price;
    }
  }
  return {
    total,
    missed,
    rate: total === 0 ? null : Math.round((missed / total) * 1000) / 10,
    lost: round2(lost),
  };
}

export function noShowsByMonth(months: string[], rows: NoShowRow[]): (NoShowStats & { month: string })[] {
  return months.map((month) => ({ month, ...noShowStats(rows.filter((r) => r.month === month)) }));
}

export function reminderComparison(rows: NoShowRow[]) {
  const reminded = noShowStats(rows.filter((r) => r.reminded));
  const notReminded = noShowStats(rows.filter((r) => !r.reminded));
  return {
    reminded,
    notReminded,
    /** Os dois lados têm atendimentos suficientes para comparar. */
    enough: reminded.total >= MIN_SAMPLE && notReminded.total >= MIN_SAMPLE,
  };
}
