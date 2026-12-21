import Link from "next/link";
import { CtaLink } from "@/components/landing/cta";
import { TalcoMark } from "@/components/talco-mark";
import { TRIAL_DAYS } from "@/lib/plan";

/** Cabeçalho e rodapé enxutos das páginas de comparação. */
export function CompareShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <Link href="/" className="inline-flex min-h-11 items-center gap-2 font-semibold">
            <TalcoMark className="size-6" />
            Talco
          </Link>
          <CtaLink href="/cadastro" size="sm">
            Testar {TRIAL_DAYS} dias
          </CtaLink>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl px-5 py-10 sm:px-8 sm:py-14">{children}</main>
      <footer className="border-t">
        <p className="mx-auto w-full max-w-4xl px-5 py-6 text-xs text-muted-foreground sm:px-8">
          © {new Date().getFullYear()} Talco. Feito em Londrina, Paraná.{" "}
          <Link href="/" className="underline underline-offset-2">
            Voltar ao início
          </Link>
        </p>
      </footer>
    </div>
  );
}

/** "2026-12-21" -> "21 de dezembro de 2026". */
export function longDate(iso: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
