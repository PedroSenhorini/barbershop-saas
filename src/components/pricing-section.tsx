import { MessageCircle } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { formatCurrency, maskPhone } from "@/lib/format";
import { PLAN_CATALOG, TRIAL_DAYS, supportWhatsApp } from "@/lib/plan";
import { cn } from "@/lib/utils";
import { whatsAppLink } from "@/lib/whatsapp";

/** Planos, valores e o WhatsApp para contratar ou mudar de plano. Usado na página inicial. */
export function PricingSection({ message }: { message: string }) {
  const support = supportWhatsApp();
  // Sem o 55 do país na máscara: (43) 99104-5329.
  const display = support ? maskPhone(support.replace(/^55(?=\d{10,11}$)/, "")) : null;

  return (
    <section id="planos" className="px-5 py-16">
      <div className="mx-auto max-w-5xl">
        <h2 className="text-center text-2xl font-semibold">Planos e valores</h2>
        <p className="mx-auto mt-2 max-w-xl text-center text-muted-foreground">
          {TRIAL_DAYS} dias grátis para testar. O valor depende de quantos profissionais atendem na barbearia.
        </p>

        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PLAN_CATALOG.map((plan) => (
            <li key={plan.id} className="flex flex-col gap-3 rounded-xl border bg-card p-5">
              <div>
                <p className="font-medium">{plan.name}</p>
                <p className="text-sm text-muted-foreground">{plan.pros}</p>
              </div>
              <p>
                <span className="text-3xl font-semibold tracking-tight">{formatCurrency(plan.price)}</span>
                <span className="text-sm text-muted-foreground"> /mês</span>
              </p>
              <p className="rounded-lg bg-muted px-3 py-2 text-sm">
                <span className="font-medium">Fundador: {formatCurrency(plan.founder)}/mês</span>
              </p>
            </li>
          ))}
        </ul>

        <p className="mx-auto mt-4 max-w-xl text-center text-sm text-muted-foreground">
          Preço de fundador: vale para as 10 primeiras barbearias e fica travado por 12 meses. Pagamento mensal por
          Pix.
        </p>

        {support && (
          <div className="mt-8 flex flex-col items-center gap-2">
            <a
              href={whatsAppLink(support, message)}
              target="_blank"
              rel="noreferrer"
              className={cn(buttonVariants({ size: "lg" }), "h-12 gap-2 px-6 text-base")}
            >
              <MessageCircle className="size-5" />
              Contratar ou mudar de plano
            </a>
            <p className="text-sm text-muted-foreground">WhatsApp {display}</p>
          </div>
        )}
      </div>
    </section>
  );
}
