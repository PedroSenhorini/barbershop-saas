import { Share2 } from "lucide-react";
import { redirect } from "next/navigation";
import { PrintButton } from "@/components/copy-button";
import { MonthSwitcher } from "@/components/month-switcher";
import { Page, PageHeader } from "@/components/page-ui";
import { buttonVariants } from "@/components/ui/button";
import { requireOwnerPage } from "@/lib/auth";
import { fetchAll } from "@/lib/customer-data";
import { EXPENSE_CATEGORIES, EXPENSE_LABEL, formatMonth, isValidMonthIso, monthRange } from "@/lib/finance";
import { closingLines, closingText, monthNotes, revenueItems } from "@/lib/fiscal";
import { formatCurrency } from "@/lib/format";
import type { ExpenseCategory } from "@/lib/supabase/types";
import { formatDayMonth, todayIso } from "@/lib/time";
import { cn } from "@/lib/utils";
import { whatsAppShareLink } from "@/lib/whatsapp";
import { loadNotes, loadRevenue, loadSettings } from "../data";

export const metadata = { title: "Fechamento do mês" };

/** Resumo do mês em uma folha, para imprimir ou mandar ao contador. */
export default async function ClosingPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { supabase, barbershop } = await requireOwnerPage();
  const settings = await loadSettings(supabase, barbershop.id);
  if (!settings || settings === "sem-tabela") redirect("/admin/fiscal");

  const tz = barbershop.timezone;
  const current = todayIso(tz).slice(0, 7);
  const { mes } = await searchParams;
  const month = isValidMonthIso(mes) && mes >= "2020-01" && mes <= current ? mes : current;
  const { first, last } = monthRange(month);

  const [{ months, rows }, notes, expenseRows] = await Promise.all([
    loadRevenue(supabase, tz, month, month),
    loadNotes(supabase, barbershop.id, month),
    fetchAll<{ category: ExpenseCategory; amount: number }>((from, to) =>
      supabase.from("expenses").select("category, amount").gte("spent_on", first).lte("spent_on", last).order("id").range(from, to),
    ),
  ]);
  const revenue = months[0];
  const { issued, monthly, issuedTotal } = monthNotes(revenueItems(rows, tz), notes.ofMonth);
  const allIssued = monthly ? [...issued, monthly] : issued;
  const expenses = EXPENSE_CATEGORIES.map((c) => ({
    label: EXPENSE_LABEL[c],
    total: Math.round(expenseRows.filter((e) => e.category === c).reduce((s, e) => s + Number(e.amount), 0) * 100) / 100,
  })).filter((e) => e.total > 0);
  const spent = expenses.reduce((s, e) => s + e.total, 0);
  const message = closingText({ shop: barbershop.name, month, revenue, expenses, issuedTotal });

  return (
    <Page>
      <div className="space-y-4 print:hidden">
        <PageHeader
          title="Fechamento do mês"
          back={{ href: `/admin/fiscal?mes=${month}`, label: "Controle fiscal" }}
          action={<MonthSwitcher path="/admin/fiscal/fechamento" month={month} current={current} />}
        />
        <div className="flex flex-wrap gap-2">
          <PrintButton />
          <a
            href={whatsAppShareLink(message)}
            target="_blank"
            rel="noreferrer"
            className={cn(buttonVariants({ variant: "outline" }), "h-11 gap-2")}
          >
            <Share2 className="size-4" />
            Mandar ao contador
          </a>
        </div>
        {month === current && <p className="text-sm text-muted-foreground">O mês ainda não acabou: os valores vão mudar.</p>}
      </div>

      {/* Folha sempre branca: é o que sai na impressora, mesmo com o painel no escuro. */}
      <article className="space-y-6 rounded-xl border bg-white p-6 text-sm text-black print:rounded-none print:border-0 print:p-0">
        <header>
          <h2 className="text-lg font-semibold">{barbershop.name}</h2>
          <p className="text-neutral-600">Fechamento de {formatMonth(month)}</p>
        </header>
        <Block title="Faturamento" lines={closingLines(revenue)} total={revenue.total} empty="Nada entrou neste mês." />
        <Block title="Gastos lançados" lines={expenses} total={spent} empty="Nenhum gasto lançado neste mês." />
        <Block
          title="Notas de serviço emitidas"
          lines={allIssued.map((n) => ({
            label: `${formatDayMonth(n.issued_on!)} · nº ${n.number} · ${n.source_kind === "mensal" ? "nota única do mês" : (n.customer_name ?? "Cliente")}`,
            total: Number(n.amount),
          }))}
          total={issuedTotal}
          empty="Nenhuma nota registrada neste mês."
        />
        <p className="text-xs text-neutral-600">
          Conta feita com o que foi lançado no Talco. O faturamento inclui o que ficou no fiado; comissão só aparece se foi lançada
          como gasto.
        </p>
      </article>
    </Page>
  );
}

function Block({
  title,
  lines,
  total,
  empty,
}: {
  title: string;
  lines: { label: string; total: number }[];
  total: number;
  empty: string;
}) {
  return (
    <section className="space-y-1.5">
      <h3 className="font-semibold">{title}</h3>
      {lines.length === 0 ? (
        <p className="text-neutral-600">{empty}</p>
      ) : (
        <dl className="divide-y divide-neutral-200 border-y border-neutral-200">
          {lines.map((l, i) => (
            <div key={i} className="flex justify-between gap-4 py-1.5">
              <dt className="min-w-0 wrap-anywhere">{l.label}</dt>
              <dd className="shrink-0 tabular-nums">{formatCurrency(l.total)}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-4 py-1.5 font-semibold">
            <dt>Total</dt>
            <dd className="tabular-nums">{formatCurrency(total)}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}
