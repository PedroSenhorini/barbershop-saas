import { describe, expect, it } from "vitest";
import { lastMonths, revenueByMonth } from "./reports";
import {
  closingText,
  consolidatedAvailable,
  cnpjScope,
  limitMessage,
  meiLimit,
  meiStatus,
  monthNotes,
  openingMonths,
  revenueItems,
  yearDeclaration,
  type FiscalNote,
  type RevenueItem,
} from "./fiscal";

const item = (over: Partial<RevenueItem> = {}): RevenueItem => ({
  kind: "atendimento",
  id: "a1",
  date: "2027-01-10",
  customer: "João",
  label: "Corte",
  amount: 40,
  ...over,
});

const note = (over: Partial<FiscalNote> = {}): FiscalNote => ({
  id: "n1",
  source_kind: "atendimento",
  source_id: "a1",
  month: "2027-01",
  service_date: "2027-01-10",
  customer_name: "João",
  amount: 40,
  reason: "cnpj",
  number: null,
  issued_on: null,
  ...over,
});

describe("meiLimit", () => {
  it("usa o teto de cada ano", () => {
    expect(meiLimit(2026)).toBe(81_000);
    expect(meiLimit(2027)).toBe(110_000);
    expect(meiLimit(2028)).toBe(140_000);
    expect(meiLimit(2031)).toBe(140_000);
  });

  it("é proporcional no ano em que o CNPJ abriu, contando o mês de abertura inteiro", () => {
    expect(meiLimit(2027, "2027-07")).toBe(55_000.02); // 6 × 9.166,67, o valor da norma
    expect(meiLimit(2026, "2026-10")).toBe(20_250);
    expect(meiLimit(2027, "2027-01")).toBe(110_000);
    expect(meiLimit(2027, "2026-10")).toBe(110_000);
  });
});

describe("meiStatus", () => {
  it("avisa a partir de 80% e separa o excesso de até 20%", () => {
    expect(meiStatus(87_999, 110_000).level).toBe("ok");
    expect(meiStatus(88_000, 110_000).level).toBe("perto");
    expect(meiStatus(110_000, 110_000).level).toBe("perto");
    expect(meiStatus(110_000.01, 110_000).level).toBe("passou");
    expect(meiStatus(132_000, 110_000).level).toBe("passou");
    expect(meiStatus(132_000.01, 110_000).level).toBe("estourou");
  });

  it("diz quanto ainda cabe, sem ficar negativo", () => {
    expect(meiStatus(100_000, 110_000)).toMatchObject({ remaining: 10_000, percent: 91 });
    expect(meiStatus(120_000, 110_000)).toMatchObject({ remaining: 0, excess: 10_000 });
  });

  it("não mostra 100% antes de chegar no teto", () => {
    expect(meiStatus(109_900, 110_000).percent).toBe(99);
  });
});

describe("monthNotes", () => {
  it("a nota única do mês fica só com quem não tem nota própria", () => {
    const items = [item(), item({ id: "a2", amount: 50 }), item({ kind: "clube", id: "c1", amount: 100 })];
    const r = monthNotes(items, [note()]);
    expect(r.services).toBe(190);
    expect(r.unmarkedTotal).toBe(150);
    expect(r.unmarked.map((i) => i.id)).toEqual(["a2", "c1"]);
    expect(r.pending).toHaveLength(1);
    expect(r.issued).toHaveLength(0);
  });

  it("nota com número conta como emitida", () => {
    const r = monthNotes([item()], [note({ number: "12", issued_on: "2027-01-11" })]);
    expect(r.pending).toHaveLength(0);
    expect(r.issuedTotal).toBe(40);
  });

  it("não confunde fontes diferentes com o mesmo id", () => {
    const r = monthNotes([item({ kind: "clube" })], [note()]);
    expect(r.unmarked).toHaveLength(1);
  });

  it("nota a emitir acompanha o valor de hoje do atendimento", () => {
    expect(monthNotes([item({ amount: 60 })], [note()]).pending[0]).toMatchObject({ amount: 60, warning: null });
    expect(monthNotes([], [note()]).pending[0]).toMatchObject({ amount: 40, warning: "sumiu" });
  });

  it("nota já emitida guarda o valor emitido e avisa se o atendimento mudou", () => {
    const issued = note({ number: "12", issued_on: "2027-01-11" });
    expect(monthNotes([item({ amount: 60 })], [issued]).issued[0]).toMatchObject({ amount: 40, currentAmount: 60, warning: "valor" });
    expect(monthNotes([item()], [issued]).issued[0].warning).toBeNull();
    expect(monthNotes([], [issued]).issued[0].warning).toBe("sumiu");
  });

  it("nota única já emitida: mostra a diferença se entrou atendimento depois", () => {
    const monthly = note({
      id: "m1", source_kind: "mensal", source_id: null, reason: "normal", amount: 50, number: "9", issued_on: "2027-01-31",
    });
    const items = [item({ id: "a2", amount: 50 }), item({ id: "a3", amount: 30 })];
    const r = monthNotes(items, [monthly]);
    expect(r.monthly?.id).toBe("m1");
    expect(r.monthlyDifference).toBe(30);
    expect(r.issuedTotal).toBe(50);
    expect(r.issued).toHaveLength(0);
  });
});

describe("limitMessage", () => {
  const msg = (total: number, year = 2026, opened: string | null = null) =>
    limitMessage(total, year, opened).replace(/\u00a0/g, " ");

  it("em 2026 segue a regra de passagem para 2027", () => {
    expect(msg(50_000)).toContain("R$ 31.000,00");
    expect(msg(97_200)).toContain("continua MEI em 2027");
    expect(msg(97_201)).toContain("pedir de novo em janeiro de 2027");
    expect(msg(110_000)).toContain("pedir de novo em janeiro de 2027");
    expect(msg(110_001)).toContain("não pode ser MEI em 2027");
  });

  it("não aplica a regra de 2026 em outro ano nem no ano de abertura", () => {
    expect(msg(120_000, 2027)).not.toContain("continua MEI");
    expect(msg(120_000, 2027)).toContain("contador");
    expect(msg(25_000, 2026, "2026-10")).not.toContain("janeiro de 2027");
    expect(msg(25_000, 2026, "2026-10")).toContain("contador");
  });
});

describe("revenueItems", () => {
  const tz = "America/Sao_Paulo";
  const service = { id: "s1", name: "Corte", price: 40 };
  const appt = { id: "a1", scheduled_at: "2027-01-10T13:00:00+00:00", customer_name: "João", payment_method: "pix" as const, amount_paid: 45, service };
  const appointments = [
    appt,
    { ...appt, id: "a2", amount_paid: null },
    { ...appt, id: "a3", payment_method: "fiado" as const, amount_paid: 30 },
    { ...appt, id: "a4", payment_method: "plano" as const, amount_paid: 0 },
    { ...appt, id: "a5", payment_method: "pacote" as const, amount_paid: 40 },
    { ...appt, id: "a6", amount_paid: 0 },
    // 23h30 de 31/01 em São Paulo já é fevereiro em UTC.
    { ...appt, id: "a7", scheduled_at: "2027-02-01T02:30:00+00:00", amount_paid: 10 },
  ];
  const clubPayments = [{ id: "c1", paid_on: "2027-01-05", amount: 90, subscription: { customer: { name: "Ana" }, plan: { name: "Mensal" } } }];
  const packages = [{ id: "p1", purchased_on: "2027-01-06", price: 160, name: "4 cortes", customer: { name: "Rui" } }];

  it("deixa de fora plano, pacote usado e cortesia", () => {
    const items = revenueItems({ appointments, clubPayments, packages }, tz);
    expect(items.map((i) => i.id).sort()).toEqual(["a1", "a2", "a3", "a7", "c1", "p1"]);
    expect(items.find((i) => i.id === "a7")?.date).toBe("2027-01-31");
    expect(items.find((i) => i.id === "c1")).toMatchObject({ kind: "clube", customer: "Ana", amount: 90 });
  });

  it("soma igual ao faturamento de serviços dos Relatórios", () => {
    const items = revenueItems({ appointments, clubPayments, packages }, tz);
    const [r] = revenueByMonth(
      ["2027-01"],
      appointments.map((a) => ({ ...a, month: "2027-01" })),
      [],
      clubPayments.map((c) => ({ month: "2027-01", amount: c.amount })),
      packages.map((c) => ({ month: "2027-01", price: c.price })),
    );
    expect(items.reduce((t, i) => t + i.amount, 0)).toBe(r.services + r.club + r.packages);
  });
});

describe("openingMonths e cnpjScope", () => {
  it("oferece os meses de 2026 até o atual, do mais novo ao mais antigo", () => {
    const months = openingMonths("2027-02");
    expect(months[0]).toBe("2027-02");
    expect(months.at(-1)).toBe("2026-01");
    expect(months).toHaveLength(14);
  });

  it("de janeiro a maio a declaração é a do ano passado", () => {
    const year = (month: string, current: string) => cnpjScope(month, current, null).declarationYear;
    expect(year("2027-05", "2027-05")).toBe(2026);
    expect(year("2027-06", "2027-06")).toBe(2027);
    expect(year("2027-03", "2027-05")).toBe(2027);
    expect(year("2026-12", "2027-02")).toBe(2026);
  });

  it("MEI aberto em 2027 não declara 2026 nem tem nota ou teto antes de abrir", () => {
    const scope = (month: string) => cnpjScope(month, "2027-02", "2027-02");
    expect(scope("2027-02")).toEqual({ openThisYear: true, openThisMonth: true, declarationYear: 2027 });
    expect(scope("2027-01")).toEqual({ openThisYear: true, openThisMonth: false, declarationYear: 2027 });
    expect(scope("2026-12")).toEqual({ openThisYear: false, openThisMonth: false, declarationYear: null });
  });

  it("MEI aberto em 2026 declara 2026 em janeiro", () => {
    expect(cnpjScope("2027-01", "2027-01", "2026-10").declarationYear).toBe(2026);
  });
});

describe("consolidatedAvailable", () => {
  it("só para MEI, a partir de janeiro de 2027", () => {
    expect(consolidatedAvailable("mei", "2026-12")).toBe(false);
    expect(consolidatedAvailable("mei", "2027-01")).toBe(true);
    expect(consolidatedAvailable("simples", "2027-01")).toBe(false);
    expect(consolidatedAvailable("sem_cnpj", "2027-01")).toBe(false);
  });
});

describe("yearDeclaration", () => {
  it("separa produtos (comércio) de serviços e soma o que veio de fora do Talco", () => {
    const months = [
      { month: "2027-01", services: 1000, products: 100, club: 50, packages: 200, total: 1350 },
      { month: "2027-02", services: 500.1, products: 0.2, club: 0, packages: 0, total: 500.3 },
    ];
    expect(yearDeclaration(months, { prior_services: 3000, prior_products: 10 })).toEqual({
      services: 4750.1,
      products: 110.2,
      total: 4860.3,
    });
    expect(yearDeclaration(months, null).total).toBe(1850.3);
  });

  it("não conta o que entrou antes de o CNPJ abrir", () => {
    const months = lastMonths("2027-12", 12).map((month) => ({ month, services: 9000, products: 0, club: 0, packages: 0, total: 9000 }));
    const { total } = yearDeclaration(months, null, "2027-07");
    expect(total).toBe(54_000);
    expect(meiStatus(total, meiLimit(2027, "2027-07")).level).toBe("perto");
  });
});

describe("closingText", () => {
  it("monta o resumo para o contador sem linhas zeradas", () => {
    const text = closingText({
      shop: "Barbearia X",
      month: "2027-01",
      revenue: { month: "2027-01", services: 1000, products: 0, club: 50, packages: 0, total: 1050 },
      expenses: [{ label: "Aluguel", total: 500 }],
      issuedTotal: 80,
    }).replace(/\u00a0/g, " ");
    expect(text).toContain("Barbearia X");
    expect(text).toContain("janeiro de 2027");
    expect(text).toContain("Serviços: R$ 1.000,00");
    expect(text).toContain("Clube: R$ 50,00");
    expect(text).not.toContain("Produtos");
    expect(text).toContain("Aluguel: R$ 500,00");
    expect(text).toContain("Notas emitidas: R$ 80,00");
  });
});
