import Link from "next/link";
import { ActionButton, ActionForm } from "@/components/action-form";
import { Card, Empty, Page, PageHeader, Section, Stat, fieldClass } from "@/components/page-ui";
import { buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { requireStaff } from "@/lib/auth";
import { fetchAll } from "@/lib/customer-data";
import { formatCurrency } from "@/lib/format";
import { isExpired, remainingUses } from "@/lib/packages";
import { todayIso } from "@/lib/time";
import type { CustomerPackage, ServicePackage } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";
import { cancelPackage, sellPackage } from "./actions";
import { usedByPackage } from "./data";

const fmtDate = (iso: string) => iso.split("-").reverse().join("/");

export default async function PackagesPage() {
  const { supabase, profile, barbershop } = await requireStaff();
  const isOwner = profile.role === "owner";
  const today = todayIso(barbershop.timezone);

  const monthStart = `${today.slice(0, 7)}-01`;
  const [active, recent, monthSales, { data: models }, customers] = await Promise.all([
    // Todos os ativos (sem limite, para nenhum pacote com saldo sumir) + os 200 mais recentes de qualquer situação.
    fetchAll<CustomerPackage>((a, b) =>
      supabase.from("customer_packages").select("*").eq("status", "ativo").order("id").range(a, b),
    ),
    supabase.from("customer_packages").select("*").order("purchased_on", { ascending: false }).limit(200).throwOnError(),
    fetchAll<Pick<CustomerPackage, "price">>((a, b) =>
      supabase.from("customer_packages").select("price").gte("purchased_on", monthStart).order("id").range(a, b),
    ),
    supabase.from("service_packages").select("*").eq("active", true).order("name").throwOnError(),
    fetchAll((a, b) => supabase.from("customers").select("id, name").order("name").order("id").range(a, b)),
  ]);

  const byId = new Map<string, CustomerPackage>();
  for (const p of [...((recent.data ?? []) as CustomerPackage[]), ...active]) byId.set(p.id, p);
  const packages = [...byId.values()].sort((x, y) => (x.purchased_on < y.purchased_on ? 1 : x.purchased_on > y.purchased_on ? -1 : 0));
  const sellable = (models ?? []) as ServicePackage[];
  const used = await usedByPackage(
    supabase,
    packages.map((p) => p.id),
  );
  const customerName = new Map(customers.map((c) => [c.id, c.name]));

  // Em andamento = ativo, não vencido e com saldo; o resto vai para "Encerrados".
  const running = packages.filter(
    (p) => p.status === "ativo" && !isExpired(p.expires_on, today) && remainingUses(p, used[p.id] ?? 0) > 0,
  );
  const closed = packages.filter((p) => !running.includes(p));
  const soldThisMonth = monthSales.reduce((s, p) => s + Number(p.price), 0);
  const sessionsLeft = running.reduce((s, p) => s + remainingUses(p, used[p.id] ?? 0), 0);

  return (
    <Page>
      <PageHeader
        title="Pacotes"
        description="Pacotes de sessões pagos de uma vez, como 4 cortes. O dinheiro entra no dia da venda; ao finalizar o atendimento do cliente, escolha “Pacote” para gastar uma sessão."
        action={
          isOwner ? (
            <Link href="/admin/pacotes/modelos" className={cn(buttonVariants({ variant: "outline" }), "h-10")}>
              Modelos
            </Link>
          ) : undefined
        }
      />

      <div className="grid grid-cols-3 gap-2">
        <Stat label="Em andamento" value={String(running.length)} />
        <Stat label="Sessões a usar" value={String(sessionsLeft)} />
        <Stat label="Vendido no mês" value={formatCurrency(soldThisMonth)} tone="positive" />
      </div>

      <Section title="Em andamento">
        {running.length === 0 ? (
          <Empty>{sellable.length === 0
              ? isOwner
                ? "Crie um modelo em Modelos para começar a vender."
                : "Peça ao dono para criar um modelo de pacote."
              : "Nenhum pacote em andamento."}</Empty>
        ) : (
          <div className="space-y-2">
            {running.map((p) => {
              const left = remainingUses(p, used[p.id] ?? 0);
              return (
                <Card key={p.id} className="space-y-2 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <Link href={`/admin/clientes/${p.customer_id}`} className="font-medium hover:underline">
                        {customerName.get(p.customer_id) ?? "Cliente"}
                      </Link>
                      <p className="text-muted-foreground">
                        {p.name} · {formatCurrency(Number(p.price))} · restam {left} de {p.uses_total}
                      </p>
                      <p className="text-muted-foreground">
                        {p.expires_on ? `Vale até ${fmtDate(p.expires_on)}` : "Sem validade"} · comprado em {fmtDate(p.purchased_on)}
                      </p>
                    </div>
                    {isOwner && (
                      <ActionButton
                        action={cancelPackage}
                        fields={{ id: p.id, customerId: p.customer_id }}
                        variant="ghost"
                        confirm="Cancelar este pacote? As sessões que sobram deixam de valer. Devolver dinheiro, se for o caso, é combinado fora do sistema."
                        successMessage="Pacote cancelado."
                      >
                        Cancelar
                      </ActionButton>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </Section>

      {sellable.length > 0 && (
        <Section title="Vender pacote">
          <Card>
            <ActionForm action={sellPackage} submitLabel="Vender" successMessage="Pacote vendido!" resetOnSuccess>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-3">
                  <Label htmlFor="customerId">Cliente</Label>
                  <select id="customerId" name="customerId" required defaultValue="" className={fieldClass}>
                    <option value="" disabled>
                      Escolha o cliente
                    </option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="packageId">Pacote</Label>
                  <select id="packageId" name="packageId" required defaultValue="" className={fieldClass}>
                    <option value="" disabled>
                      Escolha o pacote
                    </option>
                    {sellable.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} — {formatCurrency(Number(m.price))}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="method">Como recebeu</Label>
                  <select id="method" name="method" required defaultValue="" className={fieldClass}>
                    <option value="" disabled>
                      Escolha
                    </option>
                    <option value="pix">Pix</option>
                    <option value="dinheiro">Dinheiro</option>
                    <option value="cartao">Cartão</option>
                  </select>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Receba o valor do pacote antes de vender: ele entra no caixa de hoje.
              </p>
            </ActionForm>
          </Card>
        </Section>
      )}

      {closed.length > 0 && (
        <Section title="Encerrados">
          <details>
            <summary className="cursor-pointer text-sm text-muted-foreground">Ver {closed.length} encerrado(s)</summary>
            <ul className="mt-2 divide-y rounded-xl border bg-card">
              {closed.map((p) => {
                const left = remainingUses(p, used[p.id] ?? 0);
                const reason =
                  p.status === "cancelado"
                    ? "cancelado"
                    : left === 0
                      ? "todas as sessões usadas"
                      : `venceu em ${p.expires_on ? fmtDate(p.expires_on) : ""}`;
                return (
                  <li key={p.id} className="flex flex-wrap justify-between gap-2 px-4 py-3 text-sm">
                    <span>
                      {customerName.get(p.customer_id) ?? "Cliente"}
                      <span className="text-muted-foreground"> · {p.name}</span>
                    </span>
                    <span className="text-muted-foreground">{reason}</span>
                  </li>
                );
              })}
            </ul>
          </details>
        </Section>
      )}
    </Page>
  );
}
