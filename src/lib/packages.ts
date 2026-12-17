/** Regras puras dos Pacotes de serviços (testadas em packages.test.ts). Datas "AAAA-MM-DD". */

export type PackageLike = {
  id: string;
  service_id: string;
  status: "ativo" | "cancelado";
  uses_total: number;
  expires_on: string | null;
};

/** Sessões que ainda restam; nunca negativo. */
export function remainingUses(p: { uses_total: number }, used: number) {
  return Math.max(0, p.uses_total - used);
}

/** O pacote vale até o último dia (inclusive): só vence quando hoje é depois dele. */
export function isExpired(expiresOn: string | null, todayIso: string) {
  return expiresOn !== null && todayIso > expiresOn;
}

/** Traduz o erro das funções do banco (sell/finish/cancel) numa frase para o barbeiro. */
export function packageErrorMessage(error: { code?: string | null; message?: string | null }, fallback: string) {
  if (error.code === "23P01") return "Esse horário já foi ocupado por outro agendamento.";
  const m = error.message ?? "";
  if (m.includes("Pacote vencido")) return "Esse pacote está vencido.";
  if (m.includes("Pacote sem saldo")) return "Esse pacote não tem mais sessões.";
  if (m.includes("Pacote cancelado")) return "Esse pacote foi cancelado.";
  if (m.includes("Pacote de outro serviço")) return "Esse pacote é de outro serviço.";
  if (m.includes("Pacote de outro cliente")) return "Esse pacote é de outro cliente.";
  if (m.includes("Atendimento já encerrado")) return "Esse atendimento já foi encerrado.";
  if (m.includes("Sem permissão")) return "Apenas o dono pode fazer isso.";
  if (m.includes("Data inválida")) return "Data inválida. Confira o relógio do aparelho.";
  if (m.includes("Modelo de pacote indisponível")) return "Esse modelo de pacote não está disponível.";
  return fallback;
}

/**
 * Qual pacote do cliente usar num atendimento: só os ativos, do mesmo serviço,
 * não vencidos e com saldo. Usa primeiro o que vence antes; sem validade fica por último.
 */
export function pickPackageToUse<T extends PackageLike>(
  packages: T[],
  usedById: Record<string, number>,
  serviceId: string,
  todayIso: string,
): T | null {
  const usable = packages.filter(
    (p) =>
      p.status === "ativo" &&
      p.service_id === serviceId &&
      !isExpired(p.expires_on, todayIso) &&
      remainingUses(p, usedById[p.id] ?? 0) > 0,
  );
  usable.sort((a, b) => {
    if (a.expires_on === b.expires_on) return 0;
    if (a.expires_on === null) return 1;
    if (b.expires_on === null) return -1;
    return a.expires_on < b.expires_on ? -1 : 1;
  });
  return usable[0] ?? null;
}
