import Link from "next/link";
import { ArrowRight, TrendingDown } from "lucide-react";
import type { requireStaff } from "@/lib/auth";
import { loadCustomerRows } from "@/lib/customer-data";
import { formatCurrency } from "@/lib/format";
import { callQueue, lostRevenue } from "@/lib/win-back";

type Supabase = Awaited<ReturnType<typeof requireStaff>>["supabase"];

/**
 * "Dinheiro parado": quanto os clientes que sumiram rendiam por mês, com a
 * porta para chamar de volta. Só aparece para o dono (mostra valores) e só
 * quando há alguém na fila. Se der erro ao calcular, some: a agenda do dia
 * não pode quebrar por causa deste cartão.
 */
export async function LostRevenueCard({ supabase }: { supabase: Supabase }) {
  let summary: { count: number; perMonth: number };
  try {
    summary = lostRevenue(callQueue(await loadCustomerRows(supabase)));
  } catch {
    return null;
  }
  if (summary.count === 0) return null;

  // Arredonda para a dezena: é uma estimativa, não um extrato.
  const perMonth = Math.round(summary.perMonth / 10) * 10;
  const people = summary.count === 1 ? "1 cliente passou" : `${summary.count} clientes passaram`;

  return (
    <Link
      href="/admin/chamar"
      className="flex items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 transition hover:border-amber-500"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-500">
        <TrendingDown className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        {perMonth > 0 ? (
          <p className="font-semibold">Cerca de {formatCurrency(perMonth)} por mês parados</p>
        ) : (
          <p className="font-semibold">Clientes para chamar de volta</p>
        )}
        <p className="text-sm text-muted-foreground">
          {people} do tempo de voltar. Chame pelo WhatsApp com a mensagem pronta.
        </p>
      </div>
      <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}
