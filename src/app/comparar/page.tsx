import type { Metadata } from "next";
import Link from "next/link";
import { COMPETITORS } from "@/lib/competitors";
import { CompareShell, longDate } from "./shell";

export const metadata: Metadata = {
  title: "Talco comparado com outros sistemas de agenda para barbearia",
  description: "Veja lado a lado o Talco, o Fio, o BarbeiroApp e o AppBarber: preços, lembrete no WhatsApp, clube de assinatura e o que cada um faz melhor.",
  alternates: { canonical: "/comparar" },
};

export default function CompareIndex() {
  return (
    <CompareShell>
      <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        Talco comparado com outros sistemas de agenda
      </h1>
      <p className="mt-4 max-w-2xl text-muted-foreground">
        Escolher sistema é decisão séria, então comparamos de forma honesta: o que cada um cobra, o que entrega e em
        que o outro é melhor que nós.
      </p>
      <ul className="mt-8 grid gap-3">
        {COMPETITORS.map((c) => (
          <li key={c.slug}>
            <Link
              href={`/comparar/${c.slug}`}
              className="block rounded-xl border bg-card p-5 transition hover:-translate-y-0.5 hover:border-foreground/30"
            >
              <p className="font-semibold">Talco ou {c.name}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {c.name}: {c.entryPrice}. Conferido em {longDate(c.checkedOn)}.
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </CompareShell>
  );
}
