/** Quantos agendamentos cada serviço teve. */
export function countByService(rows: { service_id: string | null }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { service_id } of rows) if (service_id) counts[service_id] = (counts[service_id] ?? 0) + 1;
  return counts;
}

/**
 * Ordem na página do cliente: o mais pedido primeiro. Empate (ou barbearia
 * nova, sem histórico): os cortes na frente, depois do mais barato ao mais caro.
 */
export function orderServices<T extends { id: string; name: string; price: number }>(
  services: T[],
  counts: Record<string, number>,
): T[] {
  const isCut = (s: T) => (/^corte\b/i.test(s.name.trim()) ? 0 : 1);
  return [...services].sort(
    (a, b) =>
      (counts[b.id] ?? 0) - (counts[a.id] ?? 0) ||
      isCut(a) - isCut(b) ||
      Number(a.price) - Number(b.price) ||
      a.name.localeCompare(b.name, "pt-BR"),
  );
}
