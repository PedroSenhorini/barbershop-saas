import { formatCurrency } from "@/lib/format";
import { PLAN_CATALOG, TRIAL_DAYS } from "@/lib/plan";

/**
 * Dados das páginas de comparação (/comparar). Tudo sobre concorrentes foi lido
 * nos sites oficiais deles na data em `checkedOn`; planos e preços mudam, então
 * toda página mostra a data e manda conferir no site. Quando o próprio site do
 * concorrente se contradiz ou não informa, a linha diz isso em vez de afirmar.
 * Ao conferir de novo, atualize `checkedOn` junto com os dados.
 */

const individual = PLAN_CATALOG[0];

/** Preço de entrada do Talco, sempre lido do catálogo de planos. */
export const TALCO_ENTRY_PRICE = `${formatCurrency(individual.price)}/mês (fundador ${formatCurrency(individual.founder)})`;

export type ComparisonRow = { label: string; talco: string; theirs: string };

export type Competitor = {
  slug: string;
  name: string;
  officialUrl: string;
  /** "AAAA-MM-DD": quando os dados foram lidos no site oficial. */
  checkedOn: string;
  /** Frase curta para o título e a descrição da página. */
  tagline: string;
  entryPrice: string;
  rows: ComparisonRow[];
  /** Quando a outra opção serve melhor, dito sem rodeio. */
  theirsBetter: string[];
  talcoBetter: string[];
};

const TALCO_TRIAL = `${TRIAL_DAYS} dias, sem pagar nada`;
const TALCO_REMINDER =
  "1 toque por cliente em qualquer barbearia (a mensagem já vai pronta); automático para quem conectar o WhatsApp";
const TALCO_CLUB = "Sim: planos, assinantes, vencimentos e repasse";
const TALCO_TEAM = `${PLAN_CATALOG.map((p) => `${p.name} ${formatCurrency(p.price)}`).join(", ")} (por número de profissionais; os recursos são os mesmos)`;

export const COMPETITORS: Competitor[] = [
  {
    slug: "fio",
    name: "Fio",
    officialUrl: "https://agendafio.app/precos",
    checkedOn: "2026-12-21",
    tagline: "agenda simples e barata para quem só precisa marcar horário",
    entryPrice: "R$ 29,90/mês (plano Autônomo, 1 profissional)",
    rows: [
      { label: "Preço para 1 profissional", talco: TALCO_ENTRY_PRICE, theirs: "R$ 29,90/mês (Autônomo)" },
      { label: "Teste", talco: TALCO_TRIAL, theirs: "7 dias grátis, com cartão cadastrado" },
      { label: "Preço para equipe", talco: TALCO_TEAM, theirs: "Salão R$ 69,90/mês até 5 profissionais; cada extra R$ 9,90" },
      { label: "Lembrete por WhatsApp", talco: TALCO_REMINDER, theirs: "Automático, depois de conectar o WhatsApp do salão" },
      { label: "Comissão", talco: "Sim, por barbeiro, com metas", theirs: "Sim, por profissional (não por serviço)" },
      { label: "Clube de assinatura", talco: TALCO_CLUB, theirs: "Não tem; o próprio site diz que isso exige outra ferramenta" },
      { label: "Fidelidade e cashback", talco: "Sim", theirs: "Não encontramos no site" },
      { label: "Estoque de produtos", talco: "Sim, em Produtos", theirs: "Não tem, segundo o site" },
      { label: "Lista de espera", talco: "Sim, com botão para avisar pelo WhatsApp quando abre vaga", theirs: "Não; o encaixe é manual" },
      { label: "Chamar clientes que sumiram", talco: "Sim: fila de mensagens prontas, 1 toque cada", theirs: "Não encontramos no site" },
      { label: "Relatório de faltas", talco: "Sim: taxa por mês e lembrados contra sem lembrete", theirs: "Sim, em porcentagem" },
      { label: "Nota fiscal", talco: "Não", theirs: "Não" },
    ],
    theirsBetter: [
      "Custa menos na entrada: R$ 29,90 contra R$ 39,90 (ou R$ 29,90 para as 10 primeiras barbearias do Talco).",
      "Se você só quer marcar horário e receber lembrete automático, o Fio basta e é mais simples.",
      "Plano anual com desconto, para quem prefere pagar de uma vez.",
    ],
    talcoBetter: [
      "Clube de assinatura, fidelidade, estoque e lista de espera, que o Fio não tem.",
      "Fila para chamar quem sumiu e cartão com o dinheiro parado na tela inicial.",
      "Teste de 14 dias sem cartão, contra 7 dias com cartão.",
    ],
  },
  {
    slug: "barbeiroapp",
    name: "BarbeiroApp",
    officialUrl: "https://www.barbeiro.app",
    checkedOn: "2026-12-21",
    tagline: "tem plano grátis permanente e app na loja",
    entryPrice: "Grátis (1 profissional, 100 agendamentos por mês); pagos a partir de R$ 29,90/mês",
    rows: [
      {
        label: "Preço de entrada",
        talco: TALCO_ENTRY_PRICE,
        theirs: "Grátis (1 profissional, até 100 agendamentos/mês, até 5 serviços); Starter R$ 29,90; Pro R$ 39,90",
      },
      { label: "Teste", talco: TALCO_TRIAL, theirs: "14 dias grátis, sem cartão" },
      {
        label: "Lembrete por WhatsApp",
        talco: TALCO_REMINDER,
        theirs: "Nos planos Pro (R$ 39,90) e WhatsApp Pro (R$ 99,90); o Starter não tem. No WhatsApp Pro o envio tem custo por mensagem cobrado pela Meta",
      },
      { label: "Equipe", talco: TALCO_TEAM, theirs: "Starter até 3 profissionais; Pro e WhatsApp Pro sem limite" },
      {
        label: "Assinaturas e pacotes",
        talco: `${TALCO_CLUB}; pacotes de sessões`,
        theirs: "O site lista, mas se contradiz sobre em quais planos entra; confira o plano antes de assinar",
      },
      { label: "Fidelidade e cashback", talco: "Sim", theirs: "Programa de fidelidade no Pro" },
      { label: "Lista de espera", talco: "Sim, com botão para avisar pelo WhatsApp quando abre vaga", theirs: "Não encontramos no site" },
      { label: "Chamar clientes que sumiram", talco: "Sim: fila de mensagens prontas, 1 toque cada", theirs: "Não encontramos no site" },
      { label: "Nota fiscal", talco: "Não", theirs: "Sim, como complemento NFS-e (R$ 29,90/mês)" },
      { label: "App na App Store e Google Play", talco: "Não: o site se instala no celular, sem loja", theirs: "Sim, iPhone e Android" },
    ],
    theirsBetter: [
      "Tem plano grátis permanente, que serve para quem atende sozinho e agenda pouco (até 100 por mês).",
      "App na loja e nota fiscal (NFS-e) como complemento, que o Talco ainda não tem.",
      "O WhatsApp automático está num plano de R$ 99,90, mas o plano Pro de R$ 39,90 também traz lembrete.",
    ],
    talcoBetter: [
      "Lembrete por WhatsApp de 1 toque em todos os planos, sem custo por mensagem.",
      "Lista de espera e fila para chamar quem sumiu, que não encontramos no BarbeiroApp.",
      "Os recursos não mudam de plano: só o número de profissionais muda o preço.",
    ],
  },
  {
    slug: "appbarber",
    name: "AppBarber",
    officialUrl: "https://www.appbarber.com.br",
    checkedOn: "2026-12-21",
    tagline: "sistema mais completo e mais caro, com app e nota fiscal",
    entryPrice: "R$ 79,90/mês no plano mensal (1 profissional)",
    rows: [
      {
        label: "Preço para 1 profissional",
        talco: TALCO_ENTRY_PRICE,
        theirs: "R$ 79,90/mês no mensal; R$ 67,80 no semestral e R$ 55,90 no anual (por mês)",
      },
      { label: "Preço para 2 a 5 profissionais", talco: `Duo ${formatCurrency(PLAN_CATALOG[1].price)} (2) ou Time ${formatCurrency(PLAN_CATALOG[2].price)} (3 a 5)`, theirs: "R$ 109,90/mês no mensal" },
      { label: "Teste", talco: TALCO_TRIAL, theirs: "30 dias, com todas as funções" },
      {
        label: "Lembrete ao cliente",
        talco: TALCO_REMINDER,
        theirs: "Notificação no app, e-mail e SMS; não encontramos WhatsApp como canal de lembrete no site",
      },
      { label: "Comissão", talco: "Sim, por barbeiro, com metas", theirs: "Sim, com vales e comandas" },
      { label: "Estoque de produtos", talco: "Sim, em Produtos", theirs: "Sim, mais completo (validade, inventário, custo e lucro por produto)" },
      { label: "Fidelidade", talco: "Cashback para o cliente", theirs: "Pontos trocáveis por serviços ou produtos" },
      { label: "Clube de assinatura", talco: TALCO_CLUB, theirs: "\"Clube de Clientes\" com descontos; não encontramos mensalidade recorrente no site" },
      { label: "Lista de espera", talco: "Sim, com botão para avisar pelo WhatsApp quando abre vaga", theirs: "Sim, com aviso de horário vago" },
      { label: "Chamar clientes que sumiram", talco: "Sim: fila de mensagens prontas, 1 toque cada", theirs: "Mensagens de retorno automáticas" },
      { label: "Nota fiscal", talco: "Não", theirs: "O site cita um módulo fiscal" },
      { label: "App na App Store e Google Play", talco: "Não: o site se instala no celular, sem loja", theirs: "Sim, app para profissionais e para clientes" },
    ],
    theirsBetter: [
      "É mais completo em estoque, comanda, financeiro e programa de pontos.",
      "Tem app nas lojas, módulo fiscal e 30 dias de teste.",
      "Para uma barbearia grande, com vários profissionais e controle de comanda, ele cobre mais coisa.",
    ],
    talcoBetter: [
      "Custa bem menos: R$ 39,90 contra R$ 79,90 para 1 profissional, no plano mensal.",
      "O lembrete é por WhatsApp, onde o seu cliente já está.",
      "Clube com mensalidade e uma agenda simples de usar só pelo celular, sem treinamento.",
    ],
  },
];

export function findCompetitor(slug: string) {
  return COMPETITORS.find((c) => c.slug === slug);
}
