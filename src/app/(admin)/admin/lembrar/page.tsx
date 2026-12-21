import { Empty, List, Page, PageHeader, Section } from "@/components/page-ui";
import { requireStaff } from "@/lib/auth";
import { loadPendingReminders, reminderItem, type ReminderDay, type ReminderItem } from "@/lib/reminder-queue";
import { getSiteUrl } from "@/lib/site-url";
import { addDaysIso, formatDayLong, todayIso } from "@/lib/time";
import { ReminderButton } from "./reminder-button";

export const metadata = { title: "Lembrar clientes" };

function Rows({ items, day }: { items: ReminderItem[]; day: ReminderDay }) {
  return (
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
          <ReminderButton appointmentId={item.id} href={item.href} day={day} />
        </li>
      ))}
    </List>
  );
}

export default async function RemindPage() {
  const { supabase, barbershop } = await requireStaff();
  const [todayAppts, tomorrowAppts, siteUrl] = await Promise.all([
    loadPendingReminders(supabase, barbershop.timezone, "today"),
    loadPendingReminders(supabase, barbershop.timezone, "tomorrow"),
    getSiteUrl(),
  ]);
  const today = todayAppts.map((a) => reminderItem(a, barbershop, siteUrl, "today"));
  const tomorrow = tomorrowAppts.map((a) => reminderItem(a, barbershop, siteUrl, "tomorrow"));
  const tomorrowLabel = formatDayLong(addDaysIso(todayIso(barbershop.timezone), 1));

  return (
    <Page>
      <PageHeader
        title="Lembrar clientes"
        description="Quem tem horário hoje ou amanhã e ainda não foi lembrado. Cada toque abre o WhatsApp com a mensagem pronta e o link para avisar se não puder vir; quem foi lembrado sai da fila."
      />

      {today.length > 0 && (
        <Section title={`Hoje, mais tarde (${today.length})`}>
          <Rows items={today} day="today" />
        </Section>
      )}

      <Section title={`${tomorrowLabel} (${tomorrow.length})`}>
        {tomorrow.length === 0 ? (
          <Empty>Todos os clientes de amanhã já foram lembrados. 👏</Empty>
        ) : (
          <Rows items={tomorrow} day="tomorrow" />
        )}
      </Section>
    </Page>
  );
}
