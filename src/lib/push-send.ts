import { after } from "next/server";
import webpush from "web-push";
import { buildBookingPush, pickRecipients, whenLabel } from "@/lib/push";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Envio do aviso de pedido novo (Web Push). Roda só no servidor, com a service
 * role: lê a equipe e os aparelhos da barbearia inteira.
 */

export type NewBookingPush = {
  barbershopId: string;
  barberId: string;
  customerName: string;
  serviceId: string;
  scheduledAt: string;
  timezone: string;
};

/** Sem as chaves VAPID o recurso fica desligado (não é erro). */
function configured(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return false;
  // O "subject" do VAPID é o endereço do site, nunca um e-mail pessoal.
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  const subject = site?.startsWith("https://") ? site : "https://talco.vercel.app";
  webpush.setVapidDetails(subject, publicKey, privateKey);
  return true;
}

async function send(args: NewBookingPush): Promise<void> {
  try {
    if (!configured()) return;
    const supabase = createAdminClient();

    const [{ data: staff }, { data: service }] = await Promise.all([
      supabase
        .from("users")
        .select("id, role")
        .eq("barbershop_id", args.barbershopId)
        .eq("active", true)
        .throwOnError(),
      supabase.from("services").select("name").eq("id", args.serviceId).maybeSingle().throwOnError(),
    ]);

    const recipients = pickRecipients(staff ?? [], args.barberId);
    if (recipients.length === 0) return;

    const { data: subs } = await supabase
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("barbershop_id", args.barbershopId)
      .in("user_id", recipients)
      .throwOnError();
    if (!subs || subs.length === 0) return;

    const payload = JSON.stringify(
      buildBookingPush({
        customerName: args.customerName.slice(0, 40),
        serviceName: service?.name ?? "Serviço",
        whenLabel: whenLabel(args.scheduledAt, args.timezone),
      }),
    );

    const expired: string[] = [];
    await Promise.allSettled(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payload,
            { TTL: 60 * 60, timeout: 8000 },
          );
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          // 404/410: o aparelho desinstalou ou desligou o aviso; some da lista.
          if (status === 404 || status === 410) expired.push(sub.id);
          else console.error("[push] falha ao enviar:", status ?? err);
        }
      }),
    );

    if (expired.length > 0) {
      await supabase.from("push_subscriptions").delete().in("id", expired);
    }
  } catch (err) {
    // O aviso é um extra: nada aqui pode derrubar o agendamento.
    console.error("[push] falha ao preparar o aviso:", err);
  }
}

/**
 * Dispara o aviso depois que a resposta sai (não atrasa o cliente). Fora de
 * uma requisição (scripts de teste) o `after` não existe: roda direto.
 */
export function notifyNewBooking(args: NewBookingPush): void {
  try {
    after(() => send(args));
  } catch {
    void send(args);
  }
}
