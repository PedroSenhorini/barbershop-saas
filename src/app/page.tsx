import Link from "next/link";
import {
  CalendarCheck,
  Link2,
  MessageCircle,
  Scissors,
  Smartphone,
  Users,
  Wallet,
} from "lucide-react";
import { PhoneFrame } from "@/components/phone-frame";
import { PricingSection } from "@/components/pricing-section";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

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
    description: "Chegou agendamento? Toque em “Confirmar no WhatsApp” e a mensagem já vai pronta para o cliente.",
  },
];

/** Telas reais do app (public/landing), na ordem em que a história acontece. */
const SHOWCASE = [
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
      "Veja quem vem, quanto está previsto e o que já entrou. Chegou pedido novo? Toque em “Confirmar no WhatsApp” e a mensagem já vai pronta.",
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
    title: "Cada cliente na sua etapa",
    description:
      "Novos, confirmados, a caminho, atendendo. Quando o cliente toca no link e avisa que está a caminho, o cartão dele muda de coluna sozinho.",
    src: "/landing/quadro.png",
    alt: "Quadro do dia com os clientes separados por etapa do atendimento",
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
    icon: Smartphone,
    title: "Feito para o celular",
    description: "Você gerencia a agenda inteira pelo celular, entre um corte e outro.",
  },
  {
    icon: CalendarCheck,
    title: "Sem horário duplicado",
    description: "O sistema só mostra horários livres e respeita seu intervalo de almoço.",
  },
  {
    icon: MessageCircle,
    title: "Confirmação pelo WhatsApp",
    description: "Mensagens prontas de confirmação e lembrete, enviadas do seu próprio número.",
  },
  {
    icon: Users,
    title: "Equipe",
    description: "O cliente escolhe o barbeiro e cada um vê a própria agenda.",
  },
  {
    icon: Wallet,
    title: "Faturamento do dia",
    description: "Veja quanto está previsto e quanto já entrou em cada dia.",
  },
  {
    icon: Link2,
    title: "Encaixes",
    description: "Cliente ligou ou chegou sem marcar? Lance o horário em segundos.",
  },
];

export default function LandingPage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between px-5 pb-4 pt-[calc(1rem+env(safe-area-inset-top))] sm:px-8">
        <div className="flex items-center gap-2">
          <Scissors className="size-5 text-primary" />
          <span className="font-semibold">Talco</span>
        </div>
        <Link href="/login" className={buttonVariants({ variant: "ghost" })}>
          Entrar
        </Link>
      </header>

      <section className="mx-auto grid w-full max-w-5xl items-center gap-10 px-5 pb-16 pt-10 sm:pt-16 lg:grid-cols-[1.1fr_1fr] lg:gap-8">
        <div className="flex flex-col items-center gap-6 text-center lg:items-start lg:text-left">
          <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Seus clientes agendam sozinhos. Você só corta.
          </h1>
          <p className="max-w-xl text-lg text-muted-foreground">
            Agenda online para barbearias com confirmação pelo WhatsApp. Sem app
            para baixar, sem complicação: em 1 minuto você tem seu link.
          </p>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link href="/cadastro" className={cn(buttonVariants({ size: "lg" }), "h-12 px-6 text-base")}>
              Criar minha agenda
            </Link>
            <Link
              href="/demo-barbearia"
              className={cn(buttonVariants({ size: "lg", variant: "outline" }), "h-12 px-6 text-base")}
            >
              Ver como o cliente agenda
            </Link>
          </div>
        </div>

        {/* items-start: sem isso o celular mais alto estica o outro e sobra moldura vazia. */}
        <div className="flex items-start justify-center gap-4 lg:justify-end">
          <PhoneFrame
            eager
            src="/landing/agenda.png"
            alt="Agenda do dia no celular, com os horários, os clientes e o faturamento previsto"
            className="max-w-[230px] sm:max-w-[250px]"
          />
          <PhoneFrame
            eager
            src="/landing/cliente.png"
            alt="Página do cliente com os botões Confirmo presença, Estou a caminho e Preciso cancelar"
            className="mt-12 hidden max-w-[250px] sm:block"
          />
        </div>
      </section>

      <section className="border-y bg-muted/30 px-5 py-16">
        <div className="mx-auto max-w-4xl">
          <h2 className="mb-8 text-center text-2xl font-semibold">Como funciona</h2>
          <ol className="grid gap-4 sm:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="rounded-xl border bg-card p-5">
                <span className="mb-3 flex size-8 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                  {i + 1}
                </span>
                <p className="font-medium">{step.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{step.description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="px-5 py-16">
        <div className="mx-auto max-w-5xl">
          <h2 className="text-center text-2xl font-semibold">Veja por dentro</h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-muted-foreground">
            Estas são telas reais do sistema, do jeito que você e seus clientes vão usar.
          </p>
          <div className="mt-12 space-y-16 sm:space-y-20">
            {SHOWCASE.map((item, i) => (
              <div key={item.title} className="grid items-center gap-8 md:grid-cols-2 md:gap-14">
                <div className={cn("space-y-3 text-center md:text-left", i % 2 === 1 && "md:order-2")}>
                  <p className="text-sm font-medium text-primary">{item.eyebrow}</p>
                  <h3 className="text-2xl font-semibold tracking-tight text-balance">{item.title}</h3>
                  <p className="text-muted-foreground">{item.description}</p>
                </div>
                <PhoneFrame src={item.src} alt={item.alt} className={cn(i % 2 === 1 && "md:order-1")} />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t bg-muted/30 px-5 py-16">
        <div className="mx-auto grid w-full max-w-4xl gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="space-y-2">
              <feature.icon className="size-6 text-primary" />
              <p className="font-medium">{feature.title}</p>
              <p className="text-sm text-muted-foreground">{feature.description}</p>
            </div>
          ))}
        </div>
      </section>

      <PricingSection message="Olá! Vi o site e quero saber mais sobre os planos." />

      <section className="px-5 py-16 pb-20">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 rounded-2xl bg-primary px-6 py-12 text-center text-primary-foreground">
          <h2 className="text-2xl font-semibold">Pronto para encher a agenda?</h2>
          <p className="max-w-md opacity-80">
            Crie sua conta agora e mande o link para seus clientes ainda hoje.
          </p>
          <Link
            href="/cadastro"
            className={cn(buttonVariants({ size: "lg", variant: "secondary" }), "h-12 px-6 text-base")}
          >
            Criar minha agenda
          </Link>
        </div>
      </section>

      <footer className="px-5 pb-8 text-center text-sm text-muted-foreground">
        <Link href="/privacidade" className="inline-flex min-h-11 items-center underline underline-offset-2">
          Política de privacidade
        </Link>
      </footer>
    </div>
  );
}
