import { markHandedOff } from "@/lib/agent/store";
import { notifyHandoff } from "@/lib/push-send";
import type { WhatsAppConversation } from "@/lib/supabase/types";

/**
 * O agente para e chama a equipe: marca a conversa e avisa o dono no celular,
 * uma vez por passagem. Se a conversa voltar para o agente e ele passar de
 * novo, o dono é avisado de novo.
 */
export async function handOff(
  conversation: Pick<WhatsAppConversation, "id" | "barbershop_id" | "customer_name">,
  reason: string,
): Promise<void> {
  if (!(await markHandedOff(conversation.id, reason))) return;
  notifyHandoff({
    barbershopId: conversation.barbershop_id,
    conversationId: conversation.id,
    customerName: conversation.customer_name,
    reason,
  });
}
