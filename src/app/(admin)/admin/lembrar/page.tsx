import { Empty, List, Page, PageHeader, Section } from "@/components/page-ui";
import { requireStaff } from "@/lib/auth";
import { loadPendingReminders, reminderItem } from "@/lib/reminder-queue";
import { getSiteUrl } from "@/lib/site-url";
import { addDaysIso, formatDayLong, todayIso } from "@/lib/time";
import { ReminderButton } from "./reminder-button";

export const metadata = { title: "Lembrar amanhã" };

export default async function RemindPage() {
  const { supabase, barbershop } = await requireStaff();
  const [appointments, siteUrl] = await Promise.all([
    loadPendingReminders(supabase, barbershop.timezone),
    getSiteUrl(),
  ]);
  const items = appointments.map((a) => reminderItem(a, barbershop, siteUrl));
  const tomorrow = formatDayLong(addDaysIso(todayIso(barbershop.timezone), 1));

  return (
    <Page>
      <PageHeader
        title="Lembrar amanhã"
        description="Quem tem horário amanhã e ainda não foi lembrado. Cada toque abre o WhatsApp com a mensagem pronta e o link para confirmar ou cancelar; quem foi lembrado sai da fila."
      />

      <Section title={`${tomorrow} (${items.length})`}>
        {items.length === 0 ? (
          <Empty>Todos os clientes de amanhã já foram lembrados. 👏</Empty>
        ) : (
          <List>
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <span className="w-12 shrink-0 font-semibold tabular-nums">{item.timeLabel}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{item.customerName}</p>
                  <p className="truncate text-muted-foreground">
                    {item.serviceName} · {item.phoneLabel}
                  </p>
                </div>
                <ReminderButton appointmentId={item.id} href={item.href} />
              </li>
            ))}
          </List>
        )}
      </Section>
    </Page>
  );
}
