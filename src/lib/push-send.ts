import { after } from "next/server";
import { sendNotification, setVapidDetails } from "web-push";
import { buildBookingPush, buildHandoffPush, buildNoticesPausedPush, buildPresencePush, buildWhatsAppDownPush, pickRecipients, whenLabel, type LostNotice, type WhatsAppProblem } from "@/lib/push";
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

type Device = { id: string; endpoint: string; p256dh: string; auth: string };

/** Sem as chaves VAPID o recurso fica desligado (não é erro). */
function configured(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return false;
  // O "subject" do VAPID é o endereço do site, nunca um e-mail pessoal.
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  const subject = site?.startsWith("https://") ? site : "https://talco.vercel.app";
  setVapidDetails(subject, publicKey, privateKey);
  return true;
}

/** Envia a cada aparelho e apaga os que responderam 404/410. Devolve quantos receberam. */
async function deliver(devices: Device[], payload: string): Promise<number> {
  const expired: string[] = [];
  let delivered = 0;
  await Promise.allSettled(
    devices.map(async (device) => {
      try {
        await sendNotification(
          { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
          payload,
          { TTL: 60 * 60, timeout: 8000 },
        );
        delivered += 1;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        // 404/410: o aparelho desinstalou ou desligou o aviso; some da lista.
        if (status === 404 || status === 410) expired.push(device.id);
        else console.error("[push] falha ao enviar:", status ?? err);
      }
    }),
  );
  if (expired.length > 0) {
    await createAdminClient().from("push_subscriptions").delete().in("id", expired);
  }
  return delivered;
}

async function send(args: NewBookingPush, kind: "booking" | "presence" = "booking"): Promise<void> {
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

    const { data: devices } = await supabase
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("barbershop_id", args.barbershopId)
      .in("user_id", recipients)
      .throwOnError();
    if (!devices || devices.length === 0) return;

    const payload = JSON.stringify(
      (kind === "presence" ? buildPresencePush : buildBookingPush)({
        customerName: args.customerName.slice(0, 40),
        serviceName: service?.name ?? "Serviço",
        whenLabel: whenLabel(args.scheduledAt, args.timezone),
      }),
    );
    await deliver(devices, payload);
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

/** Cliente confirmou presença (pelo WhatsApp): mesmo caminho do aviso de pedido novo. */
export function notifyPresenceConfirmed(args: NewBookingPush): void {
  try {
    after(() => send(args, "presence"));
  } catch {
    void send(args, "presence");
  }
}

/** Manda um aviso só para os donos da barbearia. */
async function sendToOwners(barbershopId: string, payload: object): Promise<void> {
  try {
    if (!configured()) return;
    const supabase = createAdminClient();
    const { data: owners } = await supabase
      .from("users")
      .select("id")
      .eq("barbershop_id", barbershopId)
      .eq("role", "owner")
      .eq("active", true)
      .throwOnError();
    const ids = (owners ?? []).map((o) => o.id);
    if (ids.length === 0) return;
    const { data: devices } = await supabase
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("barbershop_id", barbershopId)
      .in("user_id", ids)
      .throwOnError();
    if (!devices || devices.length === 0) return;
    await deliver(devices, JSON.stringify(payload));
  } catch (err) {
    console.error("[push] falha ao avisar o dono:", err);
  }
}

function notifyOwners(barbershopId: string, payload: object): void {
  try {
    after(() => sendToOwners(barbershopId, payload));
  } catch {
    void sendToOwners(barbershopId, payload);
  }
}

/** O WhatsApp da barbearia caiu: avisa o dono no celular (roda depois da resposta). */
export function notifyWhatsAppDown(barbershopId: string, problem: WhatsAppProblem, lost?: LostNotice): void {
  notifyOwners(barbershopId, buildWhatsAppDownPush(problem, lost));
}

/** O agente passou uma conversa para a equipe: avisa o dono no celular. */
export function notifyHandoff(args: {
  barbershopId: string;
  conversationId: string;
  customerName: string | null;
  reason: string;
}): void {
  notifyOwners(args.barbershopId, buildHandoffPush(args));
}

/** O teto do aviso de pedido recebido estourou: avisa o dono no celular. */
export function notifyNoticesPaused(barbershopId: string): void {
  notifyOwners(barbershopId, buildNoticesPausedPush());
}

/** Aviso de teste para os aparelhos da própria pessoa. Devolve quantos receberam. */
export async function sendTestPush(userId: string): Promise<number> {
  if (!configured()) return 0;
  const { data: devices } = await createAdminClient()
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", userId)
    .throwOnError();
  if (!devices || devices.length === 0) return 0;
  return deliver(
    devices,
    JSON.stringify({ title: "Avisos ligados ✅", body: "Os pedidos novos vão chegar assim.", url: "/admin" }),
  );
}
