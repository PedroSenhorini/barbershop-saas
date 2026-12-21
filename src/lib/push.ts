/**
 * Aviso de pedido novo no celular (Web Push). Este arquivo tem as regras puras;
 * o envio de verdade fica em `push-send.ts`.
 */

export type PushStaff = { id: string; role: string };

/** Quem recebe: o dono e o barbeiro que ficou com o horário, sem repetir. */
export function pickRecipients(staff: PushStaff[], barberId: string): string[] {
  return staff.filter((s) => s.role === "owner" || s.id === barberId).map((s) => s.id);
}

export type BookingPushInput = {
  customerName: string;
  serviceName: string;
  /** Ex.: "amanhã às 15:00". */
  whenLabel: string;
};

/**
 * Texto do aviso. Não leva o telefone do cliente: a tela de bloqueio do
 * celular pode ser vista por outras pessoas.
 */
export function buildBookingPush(input: BookingPushInput): { title: string; body: string; url: string } {
  return {
    title: "Novo pedido de horário",
    body: `${input.customerName} · ${input.serviceName} · ${input.whenLabel}`,
    url: "/admin",
  };
}
