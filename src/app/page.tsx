import Link from "next/link";
import { Crown, HandCoins, ListOrdered, Package, Percent, Repeat, ShieldAlert, Sparkles } from "lucide-react";
import { CtaLink } from "@/components/landing/cta";
import GradientWaves from "@/components/GradientWaves";
import { Showcase, type ShowcaseItem } from "@/components/landing/showcase";
import { TalcoMark } from "@/components/talco-mark";
import { PhoneFrame } from "@/components/phone-frame";
import { PricingSection } from "@/components/pricing-section";
import { formatCurrency } from "@/lib/format";
import { PLAN_CATALOG, supportWhatsApp, TRIAL_DAYS } from "@/lib/plan";
import { whatsAppLink } from "@/lib/whatsapp";

const STEPS = [
  {
    title: "Crie sua conta",
    description: "Nome da barbearia, seu WhatsApp e pronto. Já vem com serviços e horários prontos para ajustar.",
  },
  {
    title: "Divulgue seu link",
    description: "Coloque na bio do Instagram e no status do WhatsApp. O cliente agenda sozinho, a qualquer hora.",
  },
  {
    title: "Confirme com um toque",
    description: "Chegou agendamento? Toque em confirmar. Com o seu WhatsApp conectado, o aviso vai sozinho para o cliente.",
  },
];

/** Resposta a quem teme que o link encha a agenda e tire a vaga do cliente fixo. */
const CONTROL = [
  {
    title: "O cliente fixo tem a vaga guardada",
    description: "Reserve o dia e a hora de quem vem sempre. Essa vaga não aparece no link.",
  },
  {
    title: "Pedido do link espera a sua resposta",
    description: "Quem marca pelo link fica aguardando. Você confirma ou recusa.",
  },
  {
    title: "Você fecha o horário que quiser",
    description: "Bloqueie uma hora, uma tarde ou o dia todo, e o link deixa de oferecer.",
  },
];

/** Telas reais do app (public/landing), na ordem em que a história acontece. */
const SHOWCASE: ShowcaseItem[] = [
  {
    eyebrow: "Para o seu cliente",
    title: "Agenda sozinho, sem baixar nada",
    description:
      "Ele abre o seu link, escolhe o serviço, o profissional e um horário livre. O sistema só mostra o que está mesmo disponível e respeita o seu intervalo de almoço.",
    src: "/landing/agendar.png",
    alt: "Tela de agendamento do cliente, com os dias da semana e os horários livres para escolher",
  },
  {
    eyebrow: "Para você",
    title: "O dia inteiro na palma da mão",
    description:
      "Veja quem vem, quanto está previsto e o que já entrou. Chegou pedido novo? Você confirma na agenda e, com o WhatsApp conectado, o cliente recebe a mensagem na hora.",
    src: "/landing/agenda.png",
    alt: "Agenda do dia no celular, com os horários, os clientes e o faturamento previsto",
  },
  {
    eyebrow: "Para o seu cliente",
    title: "Confirma presença com um toque",
    description:
      "A mensagem leva um link pessoal: o cliente confirma, avisa que está a caminho ou cancela, sem login e sem baixar app.",
    src: "/landing/cliente.png",
    alt: "Página do cliente com os botões Confirmo presença, Estou a caminho e Preciso cancelar",
  },
  {
    eyebrow: "Para você",
    title: "Caixa do dia, sem planilha",
    description:
      "Veja quanto entrou em dinheiro, Pix e cartão, confira a gaveta no fim do dia e acompanhe os gastos do mês.",
    src: "/landing/financeiro.png",
    alt: "Tela do financeiro com o caixa do dia dividido por forma de pagamento",
  },
];

const FEATURES = [
  {
    icon: Crown,
    title: "Clube de assinatura",
    description: "Crie planos mensais, veja quem está em dia e quando vence cada assinatura, com o repasse de cada barbeiro.",
  },
  {
    icon: Sparkles,
    title: "Cashback e fidelidade",
    description: "Parte do que o cliente gasta volta como crédito para o próximo corte. Ele tem motivo para voltar.",
  },
  {
    icon: Package,
    title: "Pacotes de serviços",
    description: "Venda 4 cortes pagos de uma vez. O sistema baixa uma sessão a cada atendimento e mostra quantas sobram.",
  },
  {
    icon: ShieldAlert,
    title: "Sinal contra falta",
    description:
      "Quem já faltou paga um sinal por Pix para garantir o horário. Você confirma quando o comprovante chegar.",
  },
  {
    icon: HandCoins,
    title: "Fiado sem caderninho",
    description: "Anote quem ficou devendo e quanto, e dê baixa quando o cliente pagar.",
  },
  {
    icon: Percent,
    title: "Comissão e metas",
    description: "Veja quanto cada barbeiro ganhou no mês e acompanhe a meta da equipe, sem fazer conta.",
  },
  {
    icon: ListOrdered,
    title: "Lista de espera",
    description: "Surgiu uma vaga? Avise quem estava esperando em um toque.",
  },
  {
    icon: Repeat,
    title: "Horários fixos",
    description: "Cliente que vem sempre no mesmo dia e hora já fica reservado, sem remarcar toda semana.",
  },
];

const ENTRY = PLAN_CATALOG[0];

const EYEBROW = "text-sm font-medium text-primary";
const H2 = "mt-3 max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl";

export default function LandingPage() {
  const support = supportWhatsApp();
  return (
    <div className="flex flex-1 flex-col">
      <header className="lp-header sticky top-0 z-40">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] sm:px-8">
          <Link href="/" className="flex min-h-11 items-center gap-2" aria-label="Talco, página inicial">
            <TalcoMark className="size-7" />
            <span className="text-lg font-semibold tracking-tight">Talco</span>
          </Link>
          <nav className="flex items-center gap-1 sm:gap-2" aria-label="Principal">
            <a
              href="#como-funciona"
              className="hidden min-h-11 items-center rounded-full px-3 text-sm text-muted-foreground transition-colors hover:text-foreground md:inline-flex"
            >
              Como funciona
            </a>
            <a
              href="#planos"
              className="hidden min-h-11 items-center rounded-full px-3 text-sm text-muted-foreground transition-colors hover:text-foreground md:inline-flex"
            >
              Planos
            </a>
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center rounded-full px-3 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              Entrar
            </Link>
            <CtaLink href="/cadastro" size="sm">
              Criar agenda
            </CtaLink>
          </nav>
        </div>
      </header>

      <section className="px-3 sm:px-5">
        <div className="relative isolate mx-auto w-full max-w-[88rem] overflow-hidden rounded-[1.75rem] bg-[#0a2216] text-white sm:rounded-[2.25rem]">
          {/* Único efeito da página: ondas num canvas atrás do texto. Sem WebGL ou com "reduzir movimento" fica só o verde liso. */}
          <div className="absolute inset-0 -z-10" aria-hidden>
            <GradientWaves
              backgroundColor="#0a2216"
              horizonColor="#3aa874"
              waveColor="#1d6a43"
              crestColor="#b6f0d0"
              speed={0.5}
              amplitude={0.9}
              brightness={1.15}
              quality="medium"
              dpr={1}
              mouseInteraction={false}
            />
            <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(10_34_22/0.82)_0%,rgb(10_34_22/0.4)_50%,rgb(10_34_22/0)_100%)] max-lg:bg-[linear-gradient(180deg,rgb(10_34_22/0.82)_0%,rgb(10_34_22/0.5)_100%)]" />
          </div>

          <div className="mx-auto grid w-full max-w-6xl items-center gap-14 px-5 pb-20 pt-14 sm:px-8 sm:pt-20 lg:min-h-[min(46rem,calc(100svh-5.5rem))] lg:grid-cols-[1.15fr_1fr] lg:gap-10 lg:py-16">
            <div className="flex flex-col items-start gap-7">
              <h1 className="text-[2.3rem] leading-[1.04] font-semibold tracking-[-0.035em] sm:text-6xl lg:text-[3.25rem] xl:text-[3.75rem]">
                <span className="lp-line block overflow-hidden pb-[0.12em]">
                  <span style={{ "--d": "0.05s" } as React.CSSProperties}>Agenda online</span>
                </span>
                <span className="lp-line block overflow-hidden pb-[0.12em] text-[#8fd0aa]">
                  <span style={{ "--d": "0.15s" } as React.CSSProperties}>para barbearias.</span>
                </span>
              </h1>
              <p className="lp-rise max-w-lg text-lg leading-relaxed text-white/80" style={{ "--d": "0.3s" } as React.CSSProperties}>
                O cliente agenda pelo seu link, sem baixar app. Você confirma com um toque e o aviso chega no WhatsApp dele.
                {" "}{TRIAL_DAYS} dias para testar, depois {formatCurrency(ENTRY.price)} por mês.
              </p>
              <div className="lp-rise flex w-full flex-col gap-3 sm:w-auto sm:flex-row" style={{ "--d": "0.42s" } as React.CSSProperties}>
                <CtaLink href="/cadastro" variant="light" arrow>
                  Criar minha agenda
                </CtaLink>
                <CtaLink href="/demo-barbearia" variant="ghostLight">
                  Ver como o cliente agenda
                </CtaLink>
              </div>
            </div>

            {/* items-start: sem isso o celular mais alto estica o outro e sobra moldura vazia. */}
            <div className="flex items-start justify-center lg:justify-end">
              <div className="lp-rise" style={{ "--d": "0.2s" } as React.CSSProperties}>
                <div className="lp-drift-a">
                  <PhoneFrame
                    eager
                    src="/landing/agenda.png"
                    alt="Agenda do dia no celular, com os horários, os clientes e o faturamento previsto"
                    className="max-w-[240px] sm:max-w-[280px]"
                  />
                </div>
              </div>
              <div className="lp-rise -ml-6 mt-20 hidden sm:block" style={{ "--d": "0.34s" } as React.CSSProperties}>
                <div className="lp-drift-b">
                  <PhoneFrame
                    eager
                    src="/landing/cliente.png"
                    alt="Página do cliente com os botões Confirmo presença, Estou a caminho e Preciso cancelar"
                    className="max-w-[260px]"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="como-funciona" className="border-t">
        <div className="mx-auto w-full max-w-6xl px-5 py-24 sm:px-8">
          <p className={EYEBROW}>Como funciona</p>
          <h2 className={H2}>Do cadastro ao primeiro cliente em poucos minutos</h2>
          <ol className="mt-14 grid gap-12 sm:grid-cols-3 sm:gap-10">
            {STEPS.map((step, i) => (
              <li key={step.title} className="border-t border-foreground/15 pt-6">
                <span className="block font-mono text-5xl font-light tracking-tight text-primary tabular-nums">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <p className="mt-6 text-lg font-medium">{step.title}</p>
                <p className="mt-2 leading-relaxed text-muted-foreground">{step.description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-t">
        <div className="mx-auto grid w-full max-w-6xl gap-12 px-5 py-24 sm:px-8 lg:grid-cols-2 lg:gap-16">
          <div>
            <p className={EYEBROW}>Quem decide é você</p>
            <h2 className={H2}>Mandar o link não tira a agenda da sua mão</h2>
          </div>
          <ul>
            {CONTROL.map((item) => (
              <li key={item.title} className="border-t border-foreground/15 py-6 last:pb-0">
                <p className="text-lg font-medium">{item.title}</p>
                <p className="mt-2 leading-relaxed text-muted-foreground">{item.description}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-t">
        <div className="mx-auto w-full max-w-6xl px-5 pt-24 sm:px-8">
          <p className={EYEBROW}>Veja por dentro</p>
          <h2 className={H2}>Telas reais, do jeito que você e seus clientes vão usar</h2>
          <Showcase items={SHOWCASE} />
        </div>
      </section>

      <section className="border-t">
        <div className="mx-auto w-full max-w-6xl px-5 py-24 sm:px-8">
          <p className={EYEBROW}>Para fazer o cliente voltar</p>
          <h2 className={H2}>Clube, pacotes, sinal contra falta e comissão, tudo no mesmo plano</h2>
          <ul className="mt-14 grid gap-x-16 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <li key={feature.title} className="flex gap-4 border-t border-foreground/15 py-7">
                <feature.icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                <div>
                  <p className="font-medium">{feature.title}</p>
                  <p className="mt-1 leading-relaxed text-muted-foreground">{feature.description}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <PricingSection message="Olá! Vi o site e quero saber mais sobre os planos." />

      <section className="px-5 pb-24 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-8 rounded-3xl bg-[#0a2216] px-7 py-14 text-white sm:px-14 sm:py-20">
          <h2 className="max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-5xl">
            Pronto para encher a agenda?
          </h2>
          <p className="max-w-md text-lg text-white/80">
            Crie sua conta agora e mande o link para seus clientes ainda hoje.
          </p>
          <CtaLink href="/cadastro" variant="light" arrow>
            Criar minha agenda
          </CtaLink>
        </div>
      </section>

      <footer className="border-t">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-12 text-sm text-muted-foreground sm:grid-cols-[1.4fr_1fr_1fr] sm:px-8">
          <div className="max-w-xs space-y-3">
            <div className="flex items-center gap-2">
              <TalcoMark className="size-6" />
              <span className="text-base font-semibold text-foreground">Talco</span>
            </div>
            <p className="leading-relaxed">
              Agenda online para barbearias, com confirmação pelo WhatsApp. Feita para quem trabalha pelo celular.
            </p>
          </div>

          <nav aria-label="Rodapé" className="flex flex-col items-start">
            <p className="mb-1 font-medium text-foreground">Produto</p>
            <a href="#como-funciona" className="inline-flex min-h-11 items-center hover:text-foreground">
              Como funciona
            </a>
            <a href="#planos" className="inline-flex min-h-11 items-center hover:text-foreground">
              Planos e valores
            </a>
            <Link href="/demo-barbearia" className="inline-flex min-h-11 items-center hover:text-foreground">
              Ver como o cliente agenda
            </Link>
            <Link href="/comparar" className="inline-flex min-h-11 items-center hover:text-foreground">
              Comparar com outros sistemas
            </Link>
          </nav>

          <div className="flex flex-col items-start">
            <p className="mb-1 font-medium text-foreground">Conta</p>
            <Link href="/cadastro" className="inline-flex min-h-11 items-center hover:text-foreground">
              Criar minha agenda
            </Link>
            <Link href="/login" className="inline-flex min-h-11 items-center hover:text-foreground">
              Entrar
            </Link>
            {support && (
              <a
                href={whatsAppLink(support, "Olá! Tenho uma dúvida sobre o Talco.")}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center hover:text-foreground"
              >
                Falar no WhatsApp
              </a>
            )}
            <Link href="/privacidade" className="inline-flex min-h-11 items-center hover:text-foreground">
              Política de privacidade
            </Link>
          </div>
        </div>
        <div className="border-t">
          <p className="mx-auto w-full max-w-6xl px-5 py-5 text-xs text-muted-foreground sm:px-8">
            © {new Date().getFullYear()} Talco. Feito em Londrina, Paraná.
          </p>
        </div>
      </footer>
    </div>
  );
}

