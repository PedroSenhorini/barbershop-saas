import type { requireOwnerPage } from "@/lib/auth";
import { fetchAll } from "@/lib/customer-data";
import { monthRange } from "@/lib/finance";
import type { FiscalNote, RevenueRows } from "@/lib/fiscal";
import { lastMonths, revenueByMonth } from "@/lib/reports";
import type { FiscalSettings, FiscalYear } from "@/lib/supabase/types";
import { addDaysIso, dateIsoInZone, zonedDateTime } from "@/lib/time";

type Supabase = Awaited<ReturnType<typeof requireOwnerPage>>["supabase"];

export const APPOINTMENT_COLUMNS =
  "id, scheduled_at, customer_name, payment_method, amount_paid, service:services(id, name, price)";
export const CLUB_COLUMNS =
  "id, paid_on, amount, subscription:club_subscriptions(customer:customers(name), plan:club_plans(name))";
export const PACKAGE_COLUMNS = "id, purchased_on, price, name, customer:customers(name)";
const NOTE_COLUMNS =
  "id, source_kind, source_id, month, service_date, customer_name, amount, reason, number, issued_on";

type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

/** As tabelas fiscais ainda não existem no banco (supabase/fiscal-2026-12.sql não foi rodado). */
export function isMissingTable(error: { code?: string } | null) {
  return error?.code === "PGRST205" || error?.code === "42P01";
}

/** Situação fiscal da barbearia; "sem-tabela" se o banco ainda não foi atualizado. */
export async function loadSettings(supabase: Supabase, shopId: string): Promise<FiscalSettings | null | "sem-tabela"> {
  const { data, error } = await supabase
    .from("fiscal_settings")
    .select("*")
    .eq("barbershop_id", shopId)
    .maybeSingle();
  if (isMissingTable(error)) return "sem-tabela";
  if (error) throw error;
  return data;
}

export async function loadFiscalYears(supabase: Supabase, shopId: string): Promise<FiscalYear[]> {
  const { data } = await supabase.from("fiscal_years").select("*").eq("barbershop_id", shopId).throwOnError();
  return data ?? [];
}

/** Notas do mês e as que ficaram por emitir em outros meses. */
export async function loadNotes(supabase: Supabase, shopId: string, month: string) {
  const [ofMonth, pendingElsewhere] = await Promise.all([
    fetchAll<FiscalNote>((from, to) =>
      supabase
        .from("fiscal_notes")
        .select(NOTE_COLUMNS)
        .eq("barbershop_id", shopId)
        .eq("month", month)
        .order("service_date", { ascending: false })
        .order("id")
        .range(from, to) as unknown as Page<FiscalNote>,
    ),
    fetchAll<FiscalNote>((from, to) =>
      supabase
        .from("fiscal_notes")
        .select(NOTE_COLUMNS)
        .eq("barbershop_id", shopId)
        .neq("month", month)
        .is("issued_on", null)
        .order("service_date")
        .order("id")
        .range(from, to) as unknown as Page<FiscalNote>,
    ),
  ]);
  return { ofMonth, pendingElsewhere };
}

/** Tudo que entrou entre dois meses (inclusive), já somado por mês como nos Relatórios. */
export async function loadRevenue(supabase: Supabase, tz: string, fromMonth: string, toMonth: string) {
  const first = `${fromMonth}-01`;
  const { last } = monthRange(toMonth);
  const fromTs = zonedDateTime(first, "00:00", tz).toISOString();
  const toTs = zonedDateTime(addDaysIso(last, 1), "00:00", tz).toISOString();

  // O Supabase devolve no máximo 1000 linhas por consulta: fetchAll pagina.
  const [appointments, sales, clubPayments, packages] = await Promise.all([
    fetchAll<RevenueRows["appointments"][number]>((from, to) =>
      supabase
        .from("appointments")
        .select(APPOINTMENT_COLUMNS)
        .eq("status", "finalizado")
        .gte("scheduled_at", fromTs)
        .lt("scheduled_at", toTs)
        .order("id")
        .range(from, to) as unknown as Page<RevenueRows["appointments"][number]>,
    ),
    fetchAll<{ created_at: string; total: number }>((from, to) =>
      supabase.from("sales").select("created_at, total").gte("created_at", fromTs).lt("created_at", toTs).order("id").range(from, to),
    ),
    fetchAll<RevenueRows["clubPayments"][number]>((from, to) =>
      supabase
        .from("club_payments")
        .select(CLUB_COLUMNS)
        .gte("paid_on", first)
        .lte("paid_on", last)
        .order("id")
        .range(from, to) as unknown as Page<RevenueRows["clubPayments"][number]>,
    ),
    fetchAll<RevenueRows["packages"][number]>((from, to) =>
      supabase
        .from("customer_packages")
        .select(PACKAGE_COLUMNS)
        .gte("purchased_on", first)
        .lte("purchased_on", last)
        .order("id")
        .range(from, to) as unknown as Page<RevenueRows["packages"][number]>,
    ),
  ]);

  const monthOf = (iso: string) => dateIsoInZone(new Date(iso), tz).slice(0, 7);
  const count =
    (Number(toMonth.slice(0, 4)) - Number(fromMonth.slice(0, 4))) * 12 +
    Number(toMonth.slice(5, 7)) -
    Number(fromMonth.slice(5, 7)) +
    1;
  const months = revenueByMonth(
    lastMonths(toMonth, count),
    appointments.map((a) => ({ ...a, month: monthOf(a.scheduled_at) })),
    sales.map((s) => ({ month: monthOf(s.created_at), total: Number(s.total) })),
    clubPayments.map((p) => ({ month: p.paid_on.slice(0, 7), amount: Number(p.amount) })),
    packages.map((p) => ({ month: p.purchased_on.slice(0, 7), price: Number(p.price) })),
  );
  return { months, rows: { appointments, clubPayments, packages } satisfies RevenueRows };
}
