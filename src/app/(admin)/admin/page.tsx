import { Suspense } from "react";
import { requireStaff } from "@/lib/auth";
import { getBookableBarbers } from "@/lib/availability";
import Link from "next/link";
import { after } from "next/server";
import { refreshConnection, watchConnection } from "@/lib/agent/connection-health";
import { getConnection } from "@/lib/agent/store";
import { whatsAppNeedsAttention } from "@/lib/push";
import { getSiteUrl } from "@/lib/site-url";
import { addDaysIso, formatDayLong, isValidDateIso, todayIso, zonedDateTime } from "@/lib/time";
import type { AppointmentWithRelations } from "@/lib/supabase/types";
import { Agenda } from "./agenda";
import { DaySwitcher } from "./day-switcher";
import { InstallAppCard } from "./install-app-card";
import { packageOptionsFor } from "./pacotes/data";
import { LostRevenueCard } from "./lost-revenue-card";
import { ShareLinkCard, WelcomeCard } from "./onboarding-cards";
import { ReminderCard } from "./reminder-card";

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ dia?: string; bemvindo?: string }>;
}) {
  const { supabase, profile, barbershop } = await requireStaff();
  const params = await searchParams;
  const tz = barbershop.timezone;
  const today = todayIso(tz);
  const day = isValidDateIso(params.dia) ? params.dia : today;

  const [{ data: appointments }, { count: totalEver }, { data: services }, barbers, siteUrl, whatsappCheck] =
    await Promise.all([
      supabase
        .from("appointments")
        .select(
          "*, service:services(id, name, duration_minutes, price), barber:users(id, full_name)",
        )
        .gte("scheduled_at", zonedDateTime(day, "00:00", tz).toISOString())
        .lt("scheduled_at", zonedDateTime(addDaysIso(day, 1), "00:00", tz).toISOString())
        .order("scheduled_at", { ascending: true }).throwOnError(),
      supabase.from("appointments").select("id", { count: "exact", head: true }).throwOnError(),
      supabase
        .from("services")
        .select("id, name, duration_minutes, price")
        .eq("barbershop_id", barbershop.id)
        .eq("active", true)
        .order("price").throwOnError(),
      getBookableBarbers(barbershop.id),
      getSiteUrl(),
      getConnection(barbershop.id).then((c) => (c ? refreshConnection(c) : null)),
    ]);
  const whatsapp = whatsappCheck?.connection ?? null;
  if (whatsapp) after(() => watchConnection(whatsapp));

  // Cliente com pacote utilizável: o botão "Finalizar" oferece pagar com ele.
  const packageOptions = await packageOptionsFor(supabase, appointments ?? [], today);
  const dayAppointments = ((appointments ?? []) as AppointmentWithRelations[]).map((a) => ({
    ...a,
    package_option: packageOptions[a.id] ?? null,
  }));

  const bookingUrl = `${siteUrl}/${barbershop.slug}`;
  const isOwner = profile.role === "owner";
  const showWelcome = isOwner && (params.bemvindo === "1" || totalEver === 0);

  const whatsappDown = isOwner && whatsAppNeedsAttention(whatsapp);

  const dayLabel =
    day === today
      ? "Hoje"
      : day === addDaysIso(today, 1)
        ? "Amanhã"
        : day === addDaysIso(today, -1)
          ? "Ontem"
          : null;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 p-4 md:p-6">
      {showWelcome ? (
        <WelcomeCard bookingUrl={bookingUrl} barbershopName={barbershop.name} />
      ) : (
        <InstallAppCard />
      )}

      {!showWelcome && (
        <Suspense fallback={null}>
          <ReminderCard supabase={supabase} timezone={tz} />
        </Suspense>
      )}

      {isOwner && !showWelcome && (
        <Suspense fallback={null}>
          <LostRevenueCard supabase={supabase} />
        </Suspense>
      )}

      {whatsappDown && (
        <Link
          href="/admin/ajustes"
          className="block rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
        >
          {whatsappCheck?.problem === "servidor" ? (
            <>
              <strong>O envio automático parou.</strong> Sua agenda continua normal. Até voltar, confirme os pedidos
              pelo botão, que abre o seu WhatsApp com a mensagem pronta.
            </>
          ) : (
            <>
              <strong>O WhatsApp está desconectado.</strong> Os avisos aos clientes e o agente pararam. Toque aqui para
              reconectar.
            </>
          )}
        </Link>
      )}

      <DaySwitcher
        key={day}
        label={dayLabel ?? "Agenda"}
        sublabel={formatDayLong(day)}
        prevHref={`/admin?dia=${addDaysIso(day, -1)}`}
        nextHref={`/admin?dia=${addDaysIso(day, 1)}`}
        todayHref={day !== today ? "/admin" : null}
      >
        <Agenda
          dateIso={day}
          appointments={dayAppointments}
          barbershop={{ id: barbershop.id, name: barbershop.name, timezone: tz, siteUrl, whatsappAuto: whatsapp?.status === "conectado" }}
          services={services ?? []}
          barbers={barbers}
          currentUserId={profile.id}
        />
      </DaySwitcher>

      {!showWelcome && <ShareLinkCard bookingUrl={bookingUrl} barbershopName={barbershop.name} />}
    </div>
  );
}
