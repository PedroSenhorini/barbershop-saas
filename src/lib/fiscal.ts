import { formatMonth, paidAmount } from "@/lib/finance";
import { formatCurrency } from "@/lib/format";
import { lastMonths, type MonthRevenue } from "@/lib/reports";
import type {
  FiscalNoteReason,
  FiscalNoteSource,
  FiscalNoteRow,
  FiscalRegime,
  FiscalYear,
  PaymentMethod,
} from "@/lib/supabase/types";
import { dateIsoInZone } from "@/lib/time";

/**
 * Controle fiscal: o Talco não emite nota, só ajuda o dono a saber o que falta
 * emitir e quanto já faturou. Tudo puro (sem banco) para dar para testar.
 *
 * As regras mudam quase todo ano: tetos, datas e links ficam só aqui.
 * Conferido em 24/12/2026 na Resolução CGSN 140/2018, já com as resoluções
 * 190, 195, 196 e 198 de 2026.
 */

/** Teto anual do MEI (LC 238/2026 e Res. CGSN 198/2026). */
const MEI_LIMIT_BY_YEAR: Record<number, number> = { 2026: 81_000, 2027: 110_000, 2028: 140_000 };
const LAST_KNOWN_YEAR = 2028;

/** Nota única do mês, sem identificar cliente: art. 106-C, parágrafo único, só para MEI. */
const CONSOLIDATED_FROM = "2027-01";

/** Emissor gratuito do governo (o dono entra com a conta gov.br dele). */
export const EMISSOR_URL = "https://www.nfse.gov.br/EmissorNacional";

export const REGIMES: { value: FiscalRegime; label: string; hint: string }[] = [
  { value: "mei", label: "MEI", hint: "Microempreendedor individual." },
  { value: "simples", label: "Simples Nacional", hint: "Microempresa (ME) ou empresa de pequeno porte." },
  { value: "sem_cnpj", label: "Ainda não tenho CNPJ", hint: "Só acompanhar quanto a barbearia fatura." },
];

export const isRegime = (v: string): v is FiscalRegime => REGIMES.some((r) => r.value === v);

export const REASON_LABEL: Record<FiscalNoteReason, string> = {
  cnpj: "Cliente com CNPJ",
  pedido: "Cliente pediu a nota",
  normal: "Nota do serviço",
};

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Teto do ano. No ano em que o CNPJ abriu ele é proporcional: um doze avos por
 * mês, contando o mês de abertura inteiro.
 */
export function meiLimit(year: number, openedMonth?: string | null) {
  const limit = MEI_LIMIT_BY_YEAR[Math.min(Math.max(year, 2026), LAST_KNOWN_YEAR)];
  if (!openedMonth || Number(openedMonth.slice(0, 4)) !== year) return limit;
  const months = 13 - Number(openedMonth.slice(5, 7));
  return Math.min(limit, round(round(limit / 12) * months));
}

export type MeiLevel = "ok" | "perto" | "passou" | "estourou";

/** Situação diante do teto. "passou" = até 20% acima; "estourou" = mais que isso. */
export function meiStatus(total: number, limit: number) {
  const level: MeiLevel =
    total > round(limit * 1.2) ? "estourou" : total > limit ? "passou" : total >= round(limit * 0.8) ? "perto" : "ok";
  return {
    level,
    // Abaixo do teto nunca arredonda para 100%: pareceria que já passou.
    percent: total < limit ? Math.min(99, Math.round((total / limit) * 100)) : Math.round((total / limit) * 100),
    remaining: round(Math.max(0, limit - total)),
    excess: round(Math.max(0, total - limit)),
  };
}

/** O que dizer ao dono sobre o teto, em uma frase. */
export function limitMessage(total: number, year: number, openedMonth?: string | null) {
  const limit = meiLimit(year, openedMonth);
  const { level, remaining, excess } = meiStatus(total, limit);
  if (level === "ok") return `Ainda cabem ${formatCurrency(remaining)} até o teto.`;
  if (level === "perto") {
    return `Faltam só ${formatCurrency(remaining)} para o teto. Fale com seu contador antes de passar.`;
  }
  // Passagem de 2026 para 2027 (art. 144-G): só para quem já era MEI o ano todo.
  const transition = year === 2026 && limit === MEI_LIMIT_BY_YEAR[2026];
  if (level === "passou") {
    const start = `Passou ${formatCurrency(excess)} do teto, dentro da folga de 20%: paga imposto sobre a diferença`;
    return transition ? `${start} e continua MEI em 2027.` : `${start}. Veja com seu contador como fica o ano que vem.`;
  }
  if (!transition) {
    return `Passou ${formatCurrency(excess)} do teto, mais que a folga de 20%. Procure um contador agora: pode ser preciso sair do MEI.`;
  }
  return total <= MEI_LIMIT_BY_YEAR[2027]
    ? "Passou da folga de 20%. Para seguir no MEI é preciso pedir de novo em janeiro de 2027. Procure um contador."
    : `Passou de ${formatCurrency(MEI_LIMIT_BY_YEAR[2027])}: pela regra atual, não pode ser MEI em 2027. Procure um contador agora.`;
}

/** Meses para o dono escolher quando o CNPJ abriu, do atual até janeiro de 2026. */
export function openingMonths(current: string) {
  const count = (Number(current.slice(0, 4)) - 2026) * 12 + Number(current.slice(5, 7));
  return lastMonths(current, count).reverse();
}

/**
 * O que vale para o mês na tela, conforme a abertura do CNPJ (null = aberto
 * desde antes de 2026). De janeiro a maio, quem está no mês atual vê a
 * declaração do ano passado, se o CNPJ já existia.
 */
export function cnpjScope(month: string, current: string, openedMonth: string | null) {
  const year = Number(month.slice(0, 4));
  const existedIn = (y: number) => !openedMonth || openedMonth <= `${y}-12`;
  const lastYearDue = month === current && Number(month.slice(5, 7)) <= 5 && existedIn(year - 1);
  return {
    openThisYear: existedIn(year),
    openThisMonth: !openedMonth || month >= openedMonth,
    declarationYear: lastYearDue ? year - 1 : existedIn(year) ? year : null,
  };
}

/** Serviço que entra na conta da nota: atendimento pago, mensalidade do Clube ou pacote vendido. */
export type RevenueItem = {
  kind: Exclude<FiscalNoteSource, "mensal">;
  id: string;
  date: string;
  customer: string;
  label: string;
  amount: number;
};

export type RevenueRows = {
  /** Só atendimentos finalizados. */
  appointments: {
    id: string;
    scheduled_at: string;
    customer_name: string;
    payment_method: PaymentMethod | null;
    amount_paid: number | null;
    service: { id: string; name: string; price: number } | null;
  }[];
  clubPayments: {
    id: string;
    paid_on: string;
    amount: number;
    subscription: { customer: { name: string } | null; plan: { name: string } | null } | null;
  }[];
  packages: { id: string; purchased_on: string; price: number; name: string; customer: { name: string } | null }[];
};

/**
 * Uma linha por serviço cobrado, do mais novo para o mais antigo. Mesma regra
 * dos Relatórios (fiado conta; sessão de plano ou pacote não soma de novo), sem
 * as cortesias, que não têm valor para a nota.
 */
export function revenueItems(rows: RevenueRows, timeZone: string): RevenueItem[] {
  const items: RevenueItem[] = [
    ...rows.appointments
      .filter((a) => a.payment_method !== "plano" && a.payment_method !== "pacote")
      .map((a) => ({
        kind: "atendimento" as const,
        id: a.id,
        date: dateIsoInZone(new Date(a.scheduled_at), timeZone),
        customer: a.customer_name,
        label: a.service?.name ?? "Serviço removido",
        amount: round(paidAmount(a)),
      })),
    ...rows.clubPayments.map((c) => ({
      kind: "clube" as const,
      id: c.id,
      date: c.paid_on,
      customer: c.subscription?.customer?.name ?? "Cliente",
      label: `Clube: ${c.subscription?.plan?.name ?? "mensalidade"}`,
      amount: round(Number(c.amount)),
    })),
    ...rows.packages.map((p) => ({
      kind: "pacote" as const,
      id: p.id,
      date: p.purchased_on,
      customer: p.customer?.name ?? "Cliente",
      label: `Pacote: ${p.name}`,
      amount: round(Number(p.price)),
    })),
  ];
  return items.filter((i) => i.amount > 0).sort((a, b) => b.date.localeCompare(a.date));
}

export type FiscalNote = Pick<
  FiscalNoteRow,
  | "id"
  | "source_kind"
  | "source_id"
  | "month"
  | "service_date"
  | "customer_name"
  | "amount"
  | "reason"
  | "number"
  | "issued_on"
>;

/** "sumiu" = o atendimento saiu do faturamento; "valor" = mudou depois da nota emitida. */
export type CheckedNote = FiscalNote & { currentAmount: number | null; warning: "sumiu" | "valor" | null };

const keyOf = (kind: string, id: string | null) => `${kind}:${id}`;

/** Cruza os serviços do mês com as notas marcadas. Produto não entra: não vai na nota de serviço. */
export function monthNotes(items: RevenueItem[], notes: FiscalNote[]) {
  const monthly = notes.find((n) => n.source_kind === "mensal") ?? null;
  const single = notes.filter((n) => n.source_kind !== "mensal");
  const byKey = new Map(items.map((i) => [keyOf(i.kind, i.id), i]));
  const marked = new Set(single.map((n) => keyOf(n.source_kind, n.source_id)));

  const checked: CheckedNote[] = single.map((n) => {
    const source = byKey.get(keyOf(n.source_kind, n.source_id));
    const noteAmount = round(Number(n.amount));
    // Enquanto não foi emitida, vale o valor de hoje do atendimento.
    const amount = n.issued_on || !source ? noteAmount : source.amount;
    const warning = !source ? "sumiu" : source.amount !== amount ? "valor" : null;
    return { ...n, amount, currentAmount: source?.amount ?? null, warning };
  });
  const pending = checked.filter((n) => !n.issued_on);
  const issued = checked.filter((n) => n.issued_on);
  const unmarked = items.filter((i) => !marked.has(keyOf(i.kind, i.id)));
  const sum = (list: { amount: number }[]) => round(list.reduce((s, x) => s + Number(x.amount), 0));
  const unmarkedTotal = sum(unmarked);

  return {
    services: sum(items),
    pending,
    issued,
    unmarked,
    unmarkedTotal,
    issuedTotal: round(sum(issued) + Number(monthly?.amount ?? 0)),
    monthly,
    /** Quanto a nota única ficou diferente do que o mês mostra agora. */
    monthlyDifference: monthly ? round(unmarkedTotal - Number(monthly.amount)) : 0,
  };
}

export function consolidatedAvailable(regime: FiscalRegime, month: string) {
  return regime === "mei" && month >= CONSOLIDATED_FROM;
}

/**
 * Receita do ano como a declaração do MEI pede: total e a parte de comércio
 * (produtos). O que entrou antes de o CNPJ abrir não é do CNPJ.
 */
export function yearDeclaration(
  allMonths: MonthRevenue[],
  prior: Pick<FiscalYear, "prior_services" | "prior_products"> | null,
  openedMonth?: string | null,
) {
  const months = allMonths.filter((m) => !openedMonth || m.month >= openedMonth);
  const services = months.reduce((s, m) => s + m.services + m.club + m.packages, Number(prior?.prior_services ?? 0));
  const products = months.reduce((s, m) => s + m.products, Number(prior?.prior_products ?? 0));
  return { services: round(services), products: round(products), total: round(services + products) };
}

export function closingLines(r: MonthRevenue) {
  return [
    { label: "Serviços", total: r.services },
    { label: "Clube", total: r.club },
    { label: "Pacotes", total: r.packages },
    { label: "Produtos", total: r.products },
  ].filter((l) => l.total > 0);
}

/** Resumo do mês em texto, para mandar ao contador pelo WhatsApp. */
export function closingText(c: {
  shop: string;
  month: string;
  revenue: MonthRevenue;
  expenses: { label: string; total: number }[];
  issuedTotal: number;
}) {
  const line = (l: { label: string; total: number }) => `${l.label}: ${formatCurrency(l.total)}`;
  const spent = round(c.expenses.reduce((s, e) => s + e.total, 0));
  return [
    `*${c.shop}*`,
    `Fechamento de ${formatMonth(c.month)}`,
    "",
    `*Faturamento: ${formatCurrency(c.revenue.total)}*`,
    ...closingLines(c.revenue).map(line),
    "",
    `*Gastos: ${formatCurrency(spent)}*`,
    ...c.expenses.map(line),
    "",
    `Notas emitidas: ${formatCurrency(c.issuedTotal)}`,
  ].join("\n");
}
