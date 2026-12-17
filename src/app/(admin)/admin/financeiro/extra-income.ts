import type { requireStaff } from "@/lib/auth";
import { fetchAll } from "@/lib/customer-data";
import type { CashMethod, CashMovement } from "@/lib/supabase/types";
import { zonedDateTime } from "@/lib/time";

type Supabase = Awaited<ReturnType<typeof requireStaff>>["supabase"];

export type ExtraIncome = {
  byMethod: Record<CashMethod, number>;
  sales: number;
  /** Vendas no fiado (não entram no caixa até serem pagas). */
  salesOnCredit: number;
  debtsReceived: number;
  club: number;
  /** Pacotes de serviços vendidos (entram pelo dia da venda). */
  packages: number;
  total: number;
};

/**
 * Dinheiro que entra fora dos atendimentos: vendas, fiado recebido,
 * mensalidades do Clube e pacotes vendidos, entre dois dias (fim exclusivo) no
 * fuso da barbearia.
 */
export async function extraIncome(
  supabase: Supabase,
  fromIso: string,
  toIsoExclusive: string,
  tz: string,
): Promise<ExtraIncome> {
  const from = zonedDateTime(fromIso, "00:00", tz).toISOString();
  const to = zonedDateTime(toIsoExclusive, "00:00", tz).toISOString();
  const [sales, debts, club, packages] = await Promise.all([
    fetchAll((a, b) => supabase.from("sales").select("payment_method, total").gte("created_at", from).lt("created_at", to).order("id").range(a, b)),
    fetchAll((a, b) => supabase.from("debt_payments").select("payment_method, amount").gte("paid_on", fromIso).lt("paid_on", toIsoExclusive).order("id").range(a, b)),
    fetchAll((a, b) => supabase.from("club_payments").select("payment_method, amount").gte("paid_on", fromIso).lt("paid_on", toIsoExclusive).order("id").range(a, b)),
    fetchAll((a, b) => supabase.from("customer_packages").select("payment_method, price").gte("purchased_on", fromIso).lt("purchased_on", toIsoExclusive).order("id").range(a, b)),
  ]);

  const byMethod: Record<CashMethod, number> = { dinheiro: 0, pix: 0, cartao: 0 };
  let salesTotal = 0;
  let salesOnCredit = 0;
  for (const s of sales) {
    if (s.payment_method === "fiado") salesOnCredit += Number(s.total);
    else {
      byMethod[s.payment_method] += Number(s.total);
      salesTotal += Number(s.total);
    }
  }
  let debtsReceived = 0;
  for (const d of debts) {
    byMethod[d.payment_method] += Number(d.amount);
    debtsReceived += Number(d.amount);
  }
  let clubTotal = 0;
  for (const c of club) {
    byMethod[c.payment_method] += Number(c.amount);
    clubTotal += Number(c.amount);
  }
  let packagesTotal = 0;
  for (const p of packages) {
    byMethod[p.payment_method] += Number(p.price);
    packagesTotal += Number(p.price);
  }
  return {
    byMethod,
    sales: salesTotal,
    salesOnCredit,
    debtsReceived,
    club: clubTotal,
    packages: packagesTotal,
    total: salesTotal + debtsReceived + clubTotal + packagesTotal,
  };
}

/** Troco inicial + reforços − retiradas: o que deve sobrar na gaveta além das entradas em dinheiro. */
export function drawerAdjustment(movements: Pick<CashMovement, "kind" | "amount">[]) {
  return movements.reduce(
    (s, m) => s + (m.kind === "sangria" ? -Number(m.amount) : Number(m.amount)),
    0,
  );
}
