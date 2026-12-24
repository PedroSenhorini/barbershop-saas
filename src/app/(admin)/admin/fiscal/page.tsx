import Link from "next/link";
import { AlertTriangle, ExternalLink, FileText } from "lucide-react";
import { MonthSwitcher } from "@/components/month-switcher";
import { Card, Empty, List, Page, PageHeader, Section, Stat } from "@/components/page-ui";
import { buttonVariants } from "@/components/ui/button";
import { requireOwnerPage } from "@/lib/auth";
import { formatMonth, isValidMonthIso } from "@/lib/finance";
import {
  EMISSOR_URL,
  REASON_LABEL,
  REGIMES,
  consolidatedAvailable,
  cnpjScope,
  limitMessage,
  meiLimit,
  meiStatus,
  monthNotes,
  openingMonths,
  revenueItems,
  yearDeclaration,
  type CheckedNote,
} from "@/lib/fiscal";
import { formatCurrency } from "@/lib/format";
import type { FiscalYear } from "@/lib/supabase/types";
import { dateIsoInZone, formatDayMonth, todayIso } from "@/lib/time";
import { cn } from "@/lib/utils";
import { loadFiscalYears, loadNotes, loadRevenue, loadSettings } from "./data";
import { IssueDialog, ServiceList, SettingsForm, UndoButton, UnmarkButton } from "./fiscal-client";

export const metadata = { title: "Controle fiscal" };

/** Controle fiscal do dono: o que falta emitir, o teto do MEI e os números da declaração. */
export default async function FiscalPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { supabase, barbershop } = await requireOwnerPage();
  const tz = barbershop.timezone;
  const today = todayIso(tz);
  const current = today.slice(0, 7);
  const { mes } = await searchParams;
  const month = isValidMonthIso(mes) && mes >= "2020-01" && mes <= current ? mes : current;
  const year = Number(month.slice(0, 4));

  const settings = await loadSettings(supabase, barbershop.id);
  if (settings === "sem-tabela") {
    return (
      <Page>
        <PageHeader title="Controle fiscal" />
        <Empty>Esta tela está quase pronta: falta uma atualização no sistema. Volte daqui a pouco.</Empty>
      </Page>
    );
  }

  const years = await loadFiscalYears(supabase, barbershop.id);
  const yearRow = (y: number) => years.find((r) => r.year === y) ?? null;
  const settingsForm = (
    <SettingsForm
      key={year}
      regime={settings?.regime ?? null}
      openedMonth={settings?.opened_month ?? null}
      openingOptions={openingMonths(current)}
      year={year}
      priorServices={numberOrNull(yearRow(year)?.prior_services)}
      priorProducts={numberOrNull(yearRow(year)?.prior_products)}
    />
  );

  if (!settings) {
    return (
      <Page>
        <PageHeader
          title="Controle fiscal"
          description="Saiba quanto já faturou no ano, quais notas falta emitir e tenha o mês pronto para o contador."
        />
        <Card>{settingsForm}</Card>
        <Disclaimer />
      </Page>
    );
  }

  const { regime, opened_month: opened } = settings;
  const isMei = regime === "mei";
  const scope = cnpjScope(month, current, isMei ? opened : null);
  const declYear = scope.declarationYear ?? year;
  const lastOfYear = year === Number(current.slice(0, 4)) ? current : `${year}-12`;
  const [{ months, rows }, notes] = await Promise.all([
    loadRevenue(supabase, tz, `${declYear}-01`, lastOfYear),
    loadNotes(supabase, barbershop.id, month),
  ]);

  const ofYear = (y: number) =>
    yearDeclaration(
      months.filter((m) => m.month.startsWith(`${y}-`)),
      yearRow(y),
      isMei && scope.openThisYear ? opened : null,
    );
  const total = ofYear(year).total;
  const limit = meiLimit(year, opened);
  const status = meiStatus(total, limit);
  const result = monthNotes(
    revenueItems(rows, tz).filter((i) => i.date.startsWith(month)),
    notes.ofMonth,
  );
  const elsewhere: CheckedNote[] = notes.pendingElsewhere.map((n) => ({
    ...n,
    amount: Number(n.amount),
    currentAmount: null,
    warning: null,
  }));
  const pending = [...elsewhere, ...result.pending];
  // Quem começou no Talco no meio do ano precisa dizer o que faturou antes, senão o total engana.
  const startedOn = dateIsoInZone(new Date(barbershop.created_at), tz);
  const lacksPrior = (y: number) => !yearRow(y) && startedOn >= `${y}-01-01`;
  const missingPrior = scope.openThisYear && lacksPrior(year);
  const declaration = ofYear(declYear);

  return (
    <Page>
      <PageHeader
        title="Controle fiscal"
        description={`${REGIMES.find((r) => r.value === regime)?.label} · o Talco controla, quem emite a nota é você.`}
        action={<MonthSwitcher path="/admin/fiscal" month={month} current={current} />}
      />

      {missingPrior && (
        <a
          href="#situacao"
          className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            O total de {year} conta só o que passou pelo Talco.{" "}
            <span className="font-medium underline underline-offset-2">Diga quanto faturou fora dele.</span>
          </span>
        </a>
      )}

      {isMei && scope.openThisYear && (
        <Section title={`Teto do MEI em ${year}`}>
          <Card className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p className="text-2xl font-semibold tabular-nums">{formatCurrency(total)}</p>
              <p className="text-sm text-muted-foreground">de {formatCurrency(limit)}</p>
            </div>
            <div
              role="progressbar"
              aria-label="Quanto do teto já foi usado"
              aria-valuenow={Math.min(100, status.percent)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuetext={`${status.percent}% do teto`}
              className="h-2.5 overflow-hidden rounded-full bg-muted"
            >
              <div className={cn("h-full rounded-full", LEVEL_BAR[status.level])} style={{ width: `${Math.min(100, status.percent)}%` }} />
            </div>
            <p className={cn("text-sm", LEVEL_TEXT[status.level])}>
              <span className="font-medium">{status.percent}% usado.</span> {limitMessage(total, year, opened)}
            </p>
            {limit !== meiLimit(year) && (
              <p className="text-xs text-muted-foreground">
                Teto menor porque o MEI abriu em {formatMonth(opened!)}. Só conta o que entrou desse mês em diante.
              </p>
            )}
          </Card>
        </Section>
      )}

      {isMei && !scope.openThisMonth && (
        <Empty>Seu MEI abriu em {formatMonth(opened!)}: neste mês ainda não havia nota para emitir.</Empty>
      )}

      {regime === "sem_cnpj" || !scope.openThisYear ? (
        <Section title={`Faturamento de ${year}`}>
          <YearNumbers {...ofYear(year)} />
        </Section>
      ) : (
        <>
          {scope.openThisMonth && (
            <Section title="Falta emitir" action={<EmissorLink />}>
              {pending.length === 0 ? (
                <Empty>
                  {isMei
                    ? "Nenhuma nota marcada para emitir."
                    : result.unmarked.length > 0
                      ? "Nenhum pedido de nota marcado. Veja abaixo os serviços sem nota."
                      : "Tudo em dia: nenhum serviço sem nota neste mês."}
                </Empty>
              ) : (
                <List>
                  {pending.map((n) => (
                    <NoteRow key={n.id} note={n} otherMonth={n.month !== month}>
                      <UnmarkButton id={n.id} />
                      <IssueDialog fields={{ id: n.id }} today={today} title={`Nota de ${n.customer_name ?? "cliente"}`} />
                    </NoteRow>
                  ))}
                </List>
              )}
              {isMei && (
                <p className="text-xs text-muted-foreground">
                  Cliente com CNPJ precisa de nota. Pessoa física, só se pedir.
                </p>
              )}
            </Section>
          )}

          {scope.openThisMonth && result.unmarked.length > 0 &&
            (isMei ? (
              <details className="group rounded-xl border bg-card">
                <summary className="cursor-pointer px-4 py-3.5 text-sm font-medium">Marcar cliente que precisa de nota</summary>
                <div className="border-t p-3">
                  <ServiceList key={month} items={result.unmarked} mode="marcar" today={today} />
                </div>
              </details>
            ) : (
              <Section title={`Serviços sem nota em ${formatMonth(month)}: ${result.unmarked.length}`}>
                <p className="text-sm text-muted-foreground">
                  Somam <span className="font-medium text-foreground">{formatCurrency(result.unmarkedTotal)}</span>. Emita no site
                  do governo e registre o número aqui.
                </p>
                <ServiceList key={month} items={result.unmarked} mode="emitir" today={today} />
              </Section>
            ))}

          {((scope.openThisMonth && consolidatedAvailable(regime, month)) || result.monthly) && (
            <Section title="Nota única do mês (opcional)">
              <Card className="space-y-3 text-sm">
                {result.monthly ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p>
                        <span className="font-medium">{formatCurrency(Number(result.monthly.amount))}</span> · nota{" "}
                        {result.monthly.number} de {formatDayMonth(result.monthly.issued_on!)}
                      </p>
                      <UndoButton id={result.monthly.id} />
                    </div>
                    {result.monthlyDifference !== 0 && (
                      <p className="text-amber-700 dark:text-amber-400">
                        O mês agora soma {formatCurrency(result.unmarkedTotal)}:{" "}
                        {formatCurrency(Math.abs(result.monthlyDifference))} {result.monthlyDifference > 0 ? "a mais" : "a menos"} que
                        a nota.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-2xl font-semibold tabular-nums">{formatCurrency(result.unmarkedTotal)}</p>
                      {result.unmarkedTotal > 0 && (
                        <IssueDialog
                          key={result.unmarkedTotal}
                          fields={{ month }}
                          today={today}
                          title={`Nota única de ${formatMonth(month)}`}
                          monthlyAmount={result.unmarkedTotal}
                        />
                      )}
                    </div>
                    <p className="text-muted-foreground">
                      Uma nota só com os serviços do mês, sem nome de cliente. Já tirei os marcados acima e os produtos.{" "}
                      {month === current
                        ? "Emita até o último dia do mês, depois do último atendimento."
                        : "O prazo era o último dia do mês: se não emitiu, fale com seu contador."}
                    </p>
                  </>
                )}
              </Card>
            </Section>
          )}

          {result.issued.length > 0 && (
            <Section title={`Notas emitidas de ${formatMonth(month)}`}>
              <List>
                {result.issued.map((n) => (
                  <NoteRow key={n.id} note={n}>
                    <UndoButton id={n.id} />
                  </NoteRow>
                ))}
              </List>
            </Section>
          )}

          <Section title={isMei ? `Declaração anual do MEI de ${declYear}` : `Faturamento de ${declYear}`}>
            <YearNumbers {...declaration} />
            {declYear !== year && lacksPrior(declYear) && (
              <Link
                href={`/admin/fiscal?mes=${declYear}-12#situacao`}
                className="block text-sm font-medium text-amber-700 underline underline-offset-2 dark:text-amber-400"
              >
                Falta dizer quanto faturou em {declYear} fora do Talco
              </Link>
            )}
            <p className="text-xs text-muted-foreground">
              {isMei && `Entregue até 31 de maio de ${declYear + 1}. `}
              {priorHint(yearRow(declYear))}
              Venda avulsa no balcão conta como produto; se foi serviço, avise o contador.
            </p>
          </Section>
        </>
      )}

      <Section title="Fechamento do mês">
        <Link
          href={`/admin/fiscal/fechamento?mes=${month}`}
          className={cn(buttonVariants({ variant: "outline" }), "h-11 w-full gap-2 sm:w-auto")}
        >
          <FileText className="size-4" />
          Ver fechamento de {formatMonth(month)}
        </Link>
      </Section>

      <details id="situacao" open={missingPrior} className="scroll-mt-20 rounded-xl border bg-card">
        <summary className="cursor-pointer px-4 py-3.5 text-sm font-medium">Situação da barbearia e faturamento de fora</summary>
        <div className="border-t p-4">{settingsForm}</div>
      </details>

      <Disclaimer />
    </Page>
  );
}

const LEVEL_BAR = { ok: "bg-primary", perto: "bg-amber-500", passou: "bg-destructive", estourou: "bg-destructive" };
const LEVEL_TEXT = {
  ok: "text-muted-foreground",
  perto: "text-amber-700 dark:text-amber-400",
  passou: "text-destructive",
  estourou: "text-destructive",
};

const numberOrNull = (n: number | undefined) => (n === undefined ? null : Number(n));

function priorHint(row: FiscalYear | null) {
  const prior = Number(row?.prior_services ?? 0) + Number(row?.prior_products ?? 0);
  return prior > 0 ? `Inclui ${formatCurrency(prior)} de fora do Talco. ` : "";
}

function Disclaimer() {
  return (
    <p className="text-xs text-muted-foreground">
      Conta feita com o que foi lançado no Talco, incluindo o fiado. Confirme com seu contador.
    </p>
  );
}

function EmissorLink() {
  return (
    <a
      href={EMISSOR_URL}
      target="_blank"
      rel="noreferrer"
      className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-9 gap-1.5")}
    >
      Abrir emissor do governo
      <ExternalLink className="size-3.5" />
    </a>
  );
}

function YearNumbers({ services, products, total }: { services: number; products: number; total: number }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      <Stat label="Serviços" value={formatCurrency(services)} />
      <Stat label="Produtos (comércio)" value={formatCurrency(products)} />
      <div className="col-span-2 sm:col-span-1">
        <Stat label="Total do ano" value={formatCurrency(total)} />
      </div>
    </div>
  );
}

function NoteRow({ note, otherMonth, children }: { note: CheckedNote; otherMonth?: boolean; children: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-sm">
      <div className="min-w-0 flex-1 basis-40">
        <p className="truncate font-medium">{note.customer_name ?? "Cliente"}</p>
        <p className="text-xs text-muted-foreground">
          {otherMonth ? `${formatDayMonth(note.service_date)}/${note.service_date.slice(0, 4)}` : formatDayMonth(note.service_date)}
          {note.issued_on ? ` · nota ${note.number}` : ` · ${REASON_LABEL[note.reason]}`}
        </p>
        {note.warning && (
          <p className="text-xs text-amber-700 dark:text-amber-400">
            {note.warning === "sumiu"
              ? "Esse atendimento não está mais no faturamento."
              : `O valor mudou depois da nota: hoje é ${formatCurrency(note.currentAmount ?? 0)}.`}
          </p>
        )}
      </div>
      <span className="font-medium tabular-nums">{formatCurrency(note.amount)}</span>
      <div className="flex items-center gap-1">{children}</div>
    </li>
  );
}
