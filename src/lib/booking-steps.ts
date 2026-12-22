/**
 * Etapas do agendamento público no histórico do navegador: cada avanço empilha
 * uma entrada, então o voltar do celular volta uma etapa em vez de sair da
 * página e perder as escolhas.
 */
export type BookingStep = "service" | "barber" | "datetime" | "details" | "success";

export type BookingChoices = { service: boolean; date: boolean; slot: boolean };

/** Gravado em window.history.state (o Next preserva campos extras). */
export type BookingHistoryState = { bookingStep: BookingStep; bookingDepth: number };

function field(state: unknown, key: keyof BookingHistoryState): unknown {
  return state && typeof state === "object" ? (state as Record<string, unknown>)[key] : undefined;
}

/** Qual etapa mostrar quando o navegador anda no histórico. */
export function stepFromHistory(state: unknown, current: BookingStep, has: BookingChoices): BookingStep {
  // Horário já reservado: voltar não pode reabrir o formulário e duplicar o pedido.
  if (current === "success") return "success";

  const target = field(state, "bookingStep");
  // Recarregar a página apaga as escolhas, mas não o histórico.
  if (!has.service) return "service";
  if (target === "barber") return "barber";
  if (target === "details" && has.date && has.slot) return "details";
  if ((target === "datetime" || target === "details") && has.date) return "datetime";
  return "service";
}

/** Quantas etapas foram empilhadas até aqui (0 = primeira tela). */
export function depthFromHistory(state: unknown): number {
  const depth = field(state, "bookingDepth");
  return typeof depth === "number" && depth > 0 ? depth : 0;
}
