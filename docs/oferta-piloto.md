# Oferta de piloto (decidida em 21/12/2026)

Vale para as **3 primeiras barbearias** que aceitarem. Os textos de mensagem ficam no vault
(`10-Atendimento/Roteiros-de-venda.md`); aqui estão só as regras, para a oferta não mudar de uma
conversa para a outra. Os valores vêm de `src/lib/plan.ts` (`PLAN_CATALOG`).

## O que o barbeiro recebe
1. **Teste de 14 dias sem pagar nada** e sem cartão. Nada de Pix antes do fim.
2. **Preço de fundador travado por 12 meses** depois do teste (Individual R$ 29,90; os outros planos
   estão na tabela de `prospeccao.md`). Vale para as 10 primeiras barbearias; o piloto são as 3
   primeiras dessas 10.
3. **Configuração feita por você** na primeira semana: serviços, horários, QR e pôster, e o link na
   bio do Instagram e no Google (guia em Divulgar).
4. **WhatsApp direto com você** durante o teste, sem fila de suporte.
5. Sem fidelidade: cancela quando quiser e paga mês a mês por Pix.

## O que pedimos em troca
- Uma conversa curta (cerca de 15 min) no 7º e no 14º dia, contando o que atrapalhou.
- Se ele gostar, deixar usar o depoimento dele. Só se gostar; não é condição para o preço.

## O que NÃO entra
- **Plano grátis permanente.** O BarbeiroApp já tem, e o objetivo agora é validar que alguém paga.
  Quem quiser de graça fica no teste de 14 dias.
- **Mês grátis extra** e desconto fora da tabela: o teste e o preço de fundador já são a oferta.
- Qualquer promessa de resultado ("mais clientes", "menos faltas"). Dizer só o que o sistema faz.
- Dizer "de graça": o texto é "testa 14 dias sem pagar nada".

## Regras de condução
- **Quem conta:** barbearia que criou conta e agendou pelo menos 5 horários reais no teste.
- **Prorrogar:** uma única vez, 7 dias, só se tiver usado de verdade (5+ agendamentos) e pedir. Feito
  no `/superadmin`. Sem uso, o teste acaba e a barbearia é suspensa 3 dias depois, sozinha.
- **Depois do 14º dia:** você pergunta se continua. Se sim, registra o Pix no `/superadmin` (plano e
  vencimento de 30 dias). Preço de fundador anotado no registro do vault dessa barbearia.
- **Antes do primeiro Pix:** migrar a hospedagem para uso comercial (ver `prospeccao.md`). Com 3
  pagantes de fundador (R$ 89,70) ainda não cobre o custo; a 4ª barbearia cobre. Até lá a diferença
  sai do seu bolso, e é isso que o piloto custa.

## Como medir o piloto
- 3 barbearias em teste → quantas agendaram 5+ horários → quantas pagaram.
- Aprendizado de cada uma anotado no vault (`Prospeccao-barbearias.md`).
- O piloto dá certo com **3 pagando** (critério da Etapa 7 do roteiro).
