import { formatDayLong, dateIsoInZone, formatTime } from "@/lib/time";
import { buildIcs } from "@/lib/ics";
import { getSiteUrl } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Arquivo de calendário do horário (.ics) para o cliente salvar na agenda do
 * celular. O token do link pessoal é a credencial, como na página /h/[token].
 * Só para horário ativo: cancelado ou encerrado não vira evento.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{32}$/.test(token)) return new Response("Não encontrado", { status: 404 });

  const { data } = await createAdminClient()
    .from("appointments")
    .select(
      "id, status, scheduled_at, ends_at, service:services(name), barber:users(full_name), barbershop:barbershops(name, address, timezone)",
    )
    .eq("public_token", token)
    .maybeSingle()
    .throwOnError();

  const shop = data?.barbershop as { name: string; address: string | null; timezone: string } | null;
  if (!data || !shop) return new Response("Não encontrado", { status: 404 });
  if (!["solicitado", "confirmado", "a_caminho"].includes(data.status)) {
    return new Response("Este horário não está mais ativo.", { status: 410 });
  }

  const service = (data.service as { name: string } | null)?.name ?? "Atendimento";
  const barber = (data.barber as { full_name: string } | null)?.full_name;
  const startsAt = new Date(data.scheduled_at);
  const siteUrl = await getSiteUrl();
  const link = `${siteUrl}/h/${token}`;

  const description = [
    `${service}${barber ? ` com ${barber.trim().split(/\s+/)[0]}` : ""}`,
    `${formatDayLong(dateIsoInZone(startsAt, shop.timezone))}, às ${formatTime(startsAt, shop.timezone)}`,
    `Para confirmar ou cancelar: ${link}`,
  ].join("\n");

  const ics = buildIcs({
    uid: `${data.id}@talco`,
    startsAt,
    endsAt: new Date(data.ends_at),
    summary: `${service} · ${shop.name}`,
    location: shop.address,
    description,
    url: link,
  });

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="horario.ics"',
      "Cache-Control": "private, no-store",
    },
  });
}
