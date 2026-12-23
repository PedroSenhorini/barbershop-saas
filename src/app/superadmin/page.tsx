import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { Card, Empty, fieldClass, Page, PageHeader, Stat } from "@/components/page-ui";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  BILLING_LABEL,
  billingStatus,
  paidDaysLeft,
  type BillingStatus,
} from "@/lib/billing";
import { PLAN_LABEL, trialDaysLeft } from "@/lib/plan";
import { requireSuperadmin } from "@/lib/superadmin";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn } from "@/lib/utils";
import { toWhatsAppNumber, whatsAppLink } from "@/lib/whatsapp";
import { extendTrial, registerPayment, setActive } from "./actions";

export const metadata = { title: "Assinaturas", robots: { index: false, follow: false } };

const FILTERS: { key: string; label: string; match: (s: BillingStatus) => boolean }[] = [
  { key: "todas", label: "Todas", match: () => true },
  { key: "atencao", label: "Precisam de atenção", match: (s) => ["vencendo", "vencido", "teste_vencido"].includes(s) },
  { key: "teste", label: "Em teste", match: (s) => s === "teste" || s === "teste_vencido" },
  { key: "pagantes", label: "Pagantes", match: (s) => ["pago", "vencendo", "vencido", "legado"].includes(s) },
  { key: "suspensas", label: "Suspensas", match: (s) => s === "suspenso" },
];

const TONE: Record<BillingStatus, string> = {
  suspenso: "bg-destructive/10 text-destructive",
  teste: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
  teste_vencido: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  legado: "bg-muted text-muted-foreground",
  pago: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  vencendo: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  vencido: "bg-destructive/10 text-destructive",
};

const date = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—";

/** E-mail de cada conta (id -> e-mail). Só o Auth guarda o e-mail, então lê em páginas de 1000. */
async function authEmails(admin: ReturnType<typeof createAdminClient>) {
  const map = new Map<string, string>();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) {
      // O e-mail é só um extra: se o Auth falhar, a página abre sem eles em vez de cair.
      console.error(`[superadmin] falha ao ler os e-mails no Auth (${error.status}):`, error.message);
      break;
    }
    for (const u of data.users) if (u.email) map.set(u.id, u.email);
    if (data.users.length < 1000) break;
  }
  return map;
}

export default async function SuperadminPage({
  searchParams,
}: {
  searchParams: Promise<{ f?: string; q?: string }>;
}) {
  await requireSuperadmin();
  const { f, q } = await searchParams;
  const filter = FILTERS.find((x) => x.key === f) ?? FILTERS[0];
  const query = (q ?? "").trim().toLowerCase().slice(0, 100);

  const admin = createAdminClient();
  const [{ data: shops }, { data: owners }, emailOf] = await Promise.all([
    admin.from("barbershops").select("*").order("created_at", { ascending: false }).throwOnError(),
    admin.from("users").select("id, barbershop_id, full_name").eq("role", "owner").throwOnError(),
    authEmails(admin),
  ]);
  const ownerOf = new Map((owners ?? []).map((o) => [o.barbershop_id, o]));

  const rows = (shops ?? []).map((shop) => {
    const owner = ownerOf.get(shop.id);
    return { shop, status: billingStatus(shop), owner: owner?.full_name, email: owner ? emailOf.get(owner.id) : undefined };
  });
  const count = (pred: (s: BillingStatus) => boolean) => rows.filter((r) => pred(r.status)).length;
  // A busca olha o e-mail do dono, o nome da barbearia, o nome do dono e o código.
  const matches = (r: (typeof rows)[number]) =>
    !query ||
    [r.email, r.shop.name, r.owner, r.shop.referral_code].some((v) => v?.toLowerCase().includes(query));
  const visible = rows.filter((r) => filter.match(r.status) && matches(r));
  const filterHref = (key: string, keepQuery = true) => {
    const params = new URLSearchParams();
    if (key !== "todas") params.set("f", key);
    if (query && keepQuery) params.set("q", query);
    const s = params.toString();
    return s ? `/superadmin?${s}` : "/superadmin";
  };

  return (
    <Page wide>
      <PageHeader title="Assinaturas" description="Quem está testando, quem paga e quem precisa de cobrança." />

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Stat label="Pagantes" value={String(count((s) => ["pago", "vencendo", "vencido", "legado"].includes(s)))} tone="positive" />
        <Stat label="Em teste" value={String(count((s) => s === "teste"))} />
        <Stat
          label="Precisam de atenção"
          value={String(count((s) => ["vencendo", "vencido", "teste_vencido"].includes(s)))}
          tone="warning"
        />
        <Stat label="Suspensas" value={String(count((s) => s === "suspenso"))} tone="negative" />
      </div>

      <form action="/superadmin" method="get" className="flex gap-2">
        {filter.key !== "todas" && <input type="hidden" name="f" value={filter.key} />}
        <input
          name="q"
          type="search"
          defaultValue={query}
          placeholder="Buscar por e-mail, barbearia, dono ou código"
          className={fieldClass}
          aria-label="Buscar barbearia"
        />
        <Button type="submit" className="h-11">Buscar</Button>
        {query && (
          <Link href={filterHref(filter.key, false)} className={cn(buttonVariants({ variant: "outline" }), "h-11")}>
            Limpar
          </Link>
        )}
      </form>

      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((x) => (
          <Link
            key={x.key}
            href={filterHref(x.key)}
            className={cn(buttonVariants({ variant: x.key === filter.key ? "default" : "outline", size: "sm" }))}
          >
            {x.label}
          </Link>
        ))}
      </div>

      {visible.length === 0 ? (
        <Empty>{query ? "Nenhuma barbearia encontrada para essa busca." : "Nenhuma barbearia neste filtro."}</Empty>
      ) : (
        <div className="space-y-2">
          {visible.map(({ shop, status, owner, email }) => {
            const trialLeft = trialDaysLeft(shop);
            const paidLeft = paidDaysLeft(shop);
            const phone = shop.phone ? toWhatsAppNumber(shop.phone) : null;
            return (
              <Card key={shop.id} className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{shop.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {owner ?? "Sem dono"} · código {shop.referral_code} · criada em {date(shop.created_at)}
                    </p>
                    {email && <p className="truncate text-xs text-muted-foreground">{email}</p>}
                  </div>
                  <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", TONE[status])}>
                    {BILLING_LABEL[status]}
                  </span>
                </div>

                <p className="text-sm text-muted-foreground">
                  {PLAN_LABEL[shop.plan]}
                  {shop.plan === "teste"
                    ? ` · teste até ${date(shop.trial_ends_at)}${trialLeft !== null ? ` (${trialLeft} d)` : ""}`
                    : shop.paid_until
                      ? ` · pago até ${date(shop.paid_until)}${paidLeft !== null ? ` (${paidLeft} d)` : ""}`
                      : " · sem vencimento"}
                </p>

                <details className="group rounded-lg border bg-muted/30">
                  <summary className="cursor-pointer select-none px-3 py-2 text-sm font-medium">Gerenciar</summary>
                  <div className="space-y-3 border-t p-3">
                    <form action={registerPayment} className="grid grid-cols-2 gap-2 md:grid-cols-5">
                      <input type="hidden" name="id" value={shop.id} />
                      <select name="plan" defaultValue={shop.plan === "teste" ? "ativo" : shop.plan} className={fieldClass} aria-label="Plano">
                        {(["ativo", "individual", "duo", "time", "premium"] as const).map((p) => (
                          <option key={p} value={p}>{PLAN_LABEL[p]}</option>
                        ))}
                      </select>
                      <input name="amount" inputMode="decimal" placeholder="Valor (R$)" className={fieldClass} aria-label="Valor recebido" />
                      <input name="days" type="number" min={1} max={366} defaultValue={30} className={fieldClass} aria-label="Dias" />
                      <input name="note" placeholder="Observação" maxLength={200} className={cn(fieldClass, "col-span-2 md:col-span-1")} />
                      <Button type="submit" className="h-11 col-span-2 md:col-span-1">Registrar pagamento</Button>
                    </form>

                    <div className="flex flex-wrap gap-2">
                      <form action={extendTrial} className="flex gap-2">
                        <input type="hidden" name="id" value={shop.id} />
                        <input name="days" type="number" min={1} max={60} defaultValue={7} className={cn(fieldClass, "w-20")} aria-label="Dias de teste" />
                        <Button type="submit" variant="outline" className="h-11">Estender teste</Button>
                      </form>
                      <form action={setActive}>
                        <input type="hidden" name="id" value={shop.id} />
                        <input type="hidden" name="active" value={shop.active ? "false" : "true"} />
                        <Button type="submit" variant={shop.active ? "destructive" : "outline"} className="h-11">
                          {shop.active ? "Suspender" : "Reativar"}
                        </Button>
                      </form>
                      {phone && (
                        <a
                          href={whatsAppLink(phone, `Olá! Aqui é do sistema da ${shop.name}. Passando para falar sobre o seu plano.`)}
                          target="_blank"
                          rel="noreferrer"
                          className={cn(buttonVariants({ variant: "outline" }), "h-11 gap-2")}
                        >
                          <MessageCircle className="size-4" />
                          WhatsApp
                        </a>
                      )}
                    </div>
                  </div>
                </details>
              </Card>
            );
          })}
        </div>
      )}
    </Page>
  );
}
