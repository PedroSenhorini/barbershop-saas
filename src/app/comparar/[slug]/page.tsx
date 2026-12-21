import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CtaLink } from "@/components/landing/cta";
import { COMPETITORS, findCompetitor } from "@/lib/competitors";
import { TRIAL_DAYS } from "@/lib/plan";
import { CompareShell, longDate } from "../shell";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return COMPETITORS.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = findCompetitor((await params).slug);
  if (!c) return {};
  return {
    title: `Talco ou ${c.name}: qual agenda para barbearia?`,
    description: `Comparação honesta entre o Talco e o ${c.name}: preço, lembrete no WhatsApp, clube de assinatura e o que cada um faz melhor. Dados conferidos em ${longDate(c.checkedOn)}.`,
    alternates: { canonical: `/comparar/${c.slug}` },
  };
}

export default async function ComparePage({ params }: Props) {
  const c = findCompetitor((await params).slug);
  if (!c) notFound();

  return (
    <CompareShell>
      <p className="text-sm font-medium text-primary">Comparação</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        Talco ou {c.name}: qual agenda é melhor para a sua barbearia?
      </h1>
      <p className="mt-4 max-w-2xl text-muted-foreground">
        O {c.name} é {c.tagline}. Abaixo está o que cada um cobra e entrega, e em que o outro é melhor.
        Dados do {c.name} conferidos no site oficial em {longDate(c.checkedOn)}; preços mudam, então{" "}
        <a href={c.officialUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2">
          confira no site deles
        </a>{" "}
        antes de decidir.
      </p>

      <div className="mt-8 overflow-hidden rounded-xl border">
        <div className="hidden grid-cols-[1fr_1.3fr_1.3fr] gap-4 border-b bg-muted/50 px-4 py-3 text-sm font-semibold sm:grid">
          <span />
          <span>Talco</span>
          <span>{c.name}</span>
        </div>
        <dl className="divide-y">
          {c.rows.map((r) => (
            <div key={r.label} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[1fr_1.3fr_1.3fr] sm:gap-4">
              <dt className="font-medium">{r.label}</dt>
              <dd>
                <span className="font-medium text-primary sm:hidden">Talco: </span>
                {r.talco}
              </dd>
              <dd className="text-muted-foreground">
                <span className="font-medium text-foreground sm:hidden">{c.name}: </span>
                {r.theirs}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="mt-10 grid gap-6 sm:grid-cols-2">
        <section>
          <h2 className="text-lg font-semibold">Quando o {c.name} serve melhor</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
            {c.theirsBetter.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="text-lg font-semibold">Quando o Talco serve melhor</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
            {c.talcoBetter.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      </div>

      <div className="mt-12 rounded-xl border bg-card p-6">
        <h2 className="text-xl font-semibold">Veja na prática, sem pagar nada</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Teste o Talco por {TRIAL_DAYS} dias, sem pagar nada, ou veja como o seu cliente agenda.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <CtaLink href="/cadastro" arrow>
            Criar minha agenda
          </CtaLink>
          <CtaLink href="/demo-barbearia" variant="outline">
            Ver como o cliente agenda
          </CtaLink>
        </div>
      </div>

      <nav aria-label="Outras comparações" className="mt-10 text-sm text-muted-foreground">
        Outras comparações:{" "}
        {COMPETITORS.filter((o) => o.slug !== c.slug).map((o, i) => (
          <span key={o.slug}>
            {i > 0 && " · "}
            <Link href={`/comparar/${o.slug}`} className="underline underline-offset-2">
              Talco ou {o.name}
            </Link>
          </span>
        ))}
      </nav>
    </CompareShell>
  );
}
