import { MessageCircle } from "lucide-react";
import { ctaClass } from "@/components/landing/cta";
import { formatCurrency, maskPhone } from "@/lib/format";
import { PLAN_CATALOG, TRIAL_DAYS, supportWhatsApp } from "@/lib/plan";
import { whatsAppLink } from "@/lib/whatsapp";

/** Planos, valores e o WhatsApp para contratar ou mudar de plano. Usado na página inicial. */
export function PricingSection({ message }: { message: string }) {
  const support = supportWhatsApp();
  // Sem o 55 do país na máscara: (43) 99104-5329.
  const display = support ? maskPhone(support.replace(/^55(?=\d{10,11}$)/, "")) : null;

  return (
    <section id="planos" className="border-t">
      <div className="mx-auto w-full max-w-6xl px-5 py-24 sm:px-8">
        <p className="text-sm font-medium text-primary">Planos e valores</p>
        <h2 className="mt-3 max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          {TRIAL_DAYS} dias para testar. Depois, o plano do tamanho da sua equipe.
        </h2>

        <ul className="mt-14 grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {PLAN_CATALOG.map((plan) => (
            <li
              key={plan.id}
              className="group/plan flex flex-col gap-6 bg-background p-7 transition-colors duration-300 hover:bg-muted/50"
            >
              <div>
                <p className="text-lg font-medium">{plan.name}</p>
                <p className="text-sm text-muted-foreground">{plan.pros}</p>
              </div>
              <div>
                <p className="flex items-baseline gap-1">
                  <span className="text-4xl font-semibold tracking-tight tabular-nums">
                    {formatCurrency(plan.founder)}
                  </span>
                  <span className="text-sm text-muted-foreground">/mês</span>
                </p>
                <p className="mt-1 text-sm text-primary">Preço de fundador</p>
              </div>
              <p className="mt-auto border-t pt-4 text-sm text-muted-foreground">
                Depois dos 12 meses: {formatCurrency(plan.price)}/mês
              </p>
            </li>
          ))}
        </ul>

        <p className="mt-5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          O preço de fundador vale para as 10 primeiras barbearias e fica travado por 12 meses. Pagamento mensal por
          Pix.
        </p>

        {support && (
          <div className="mt-10 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-5">
            <a href={whatsAppLink(support, message)} target="_blank" rel="noreferrer" className={ctaClass("primary")}>
              <MessageCircle className="size-5" aria-hidden />
              Contratar ou mudar de plano
            </a>
            <p className="text-sm text-muted-foreground">WhatsApp {display}</p>
          </div>
        )}
      </div>
    </section>
  );
}
