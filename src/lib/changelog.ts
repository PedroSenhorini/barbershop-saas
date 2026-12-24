/**
 * O que mudou no sistema, do mais novo para o mais antigo. Mostrado na tela
 * Novidades. Para lançar algo novo, adicione um item no topo.
 */
export type ChangelogEntry = {
  /** "AAAA-MM-DD" */
  date: string;
  title: string;
  items: string[];
};

export const CHANGELOG: ChangelogEntry[] = [
  {
    date: "2026-12-24",
    title: "Controle fiscal",
    items: [
      "Em Dinheiro → Controle fiscal, o MEI vê quanto já faturou no ano e quanto falta para o teto.",
      "Marque o cliente que precisa de nota, emita no site do governo e guarde o número aqui. O Talco controla, quem emite é você.",
      "Fechamento do mês pronto para imprimir ou mandar ao contador, e os números da declaração anual já separados.",
    ],
  },
  {
    date: "2026-12-22",
    title: "Sua logo e as fotos da equipe",
    items: [
      "Em Ajustes, coloque a logo da barbearia: ela aparece no topo da sua página e na prévia do link no WhatsApp.",
      "Em Equipe, toque no círculo de cada barbeiro para colocar a foto que o cliente vê ao escolher com quem cortar.",
      "Na página do cliente, os serviços mais pedidos aparecem primeiro e o botão voltar do celular volta uma etapa.",
    ],
  },
  {
    date: "2026-12-17",
    title: "Pacotes de serviços",
    items: [
      "Venda um pacote, como 4 cortes por um preço fechado: em Pacotes, escolha o cliente, o pacote e como ele pagou. O dinheiro entra no caixa do dia da venda.",
      "Ao finalizar o atendimento de um cliente com pacote, escolha “Pacote” para gastar uma sessão. Se desfazer a finalização, a sessão volta.",
      "O dono cria os modelos (serviço, sessões, preço e validade) em Pacotes → Modelos. O saldo de cada cliente aparece na ficha dele.",
    ],
  },
  {
    date: "2026-12-07",
    title: "Senha, privacidade e conta",
    items: [
      "Esqueci minha senha na tela de login; o dono também pode trocar a senha de um barbeiro em Equipe.",
      "Mais → Minha conta: política de privacidade e exclusão da conta.",
      "Lembretes pelo WhatsApp agora saem uma vez por dia para quem tem horário amanhã.",
    ],
  },
  {
    date: "2026-11-23",
    title: "Relatórios, desempenho e indicação",
    items: [
      "Relatórios: faturamento dos últimos 6 meses, serviços mais feitos, de onde vêm os agendamentos e ocupação da agenda.",
      "Desempenho da equipe: ranking do mês, ticket médio, clientes que voltaram e faltas.",
      "Cadastros da porta: chame no WhatsApp quem deixou o contato e marque quem virou cliente.",
      "Plano e indicação: veja seu plano, os dias de teste e mande seu link para indicar outras barbearias.",
      "Página de agendamento mostra o texto \"sobre\", o Instagram e atalhos para a lista de espera e o cadastro.",
    ],
  },
  {
    date: "2026-11-20",
    title: "Clientes, vendas e Clube",
    items: [
      "Ficha de clientes com histórico, etiquetas, cashback e fila para chamar quem sumiu.",
      "Vender no balcão, produtos, fiado, comissões e metas da equipe.",
      "Clube de assinatura: planos, assinantes, vencimentos e cobrança pelo WhatsApp.",
      "Semana, bloqueios, horários fixos e lista de espera.",
      "Divulgar: QR Code, pôster e links por canal para saber de onde vem cada cliente.",
      "Avaliação do atendimento pelo link do cliente.",
    ],
  },
];
