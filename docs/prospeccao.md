# Prospecção — o que o produto precisa ter pronto

Este arquivo cobre só a parte **técnica e de preço** da prospecção. Os textos de mensagem, as regras
de envio, os leads, o diário e os resultados ficam no vault do Pedro, que é a fonte de verdade:
`10-Atendimento/Roteiros-de-venda.md`, `10-Atendimento/Estrategia-de-conversa.md` e
`30-Projetos/Prospeccao-barbearias.md`. Não copie texto de mensagem para cá, para não existirem
duas versões.

## Antes de mandar o link de demonstração
- [ ] Abrir `talco.vercel.app/demo-barbearia` no celular e agendar um horário do começo ao fim.
- [ ] Se a demonstração for a de uma barbearia específica, abrir a página dela antes de enviar.
- [ ] Rodar `supabase/seed.sql` na manhã de uma visita presencial para recriar os horários de exemplo.
- [ ] Usar `talco.vercel.app` nas mensagens novas. O endereço antigo `barbershop-saas-jwmw.vercel.app`
      ainda responde, mas é só um alias.

## Planos e valores (fonte: `src/lib/plan.ts`, `PLAN_CATALOG`)
| Plano | Profissionais | Mensal | Fundador (10 primeiras, 12 meses) |
|---|---|---|---|
| Individual | 1 | R$ 39,90 | R$ 29,90 |
| Duo | 2 | R$ 59,90 | R$ 44,90 |
| Time | 3 a 5 | R$ 89,90 | R$ 69,90 |
| Premium | 6 ou mais | R$ 129,90 | R$ 99,90 |

Teste de 14 dias (`TRIAL_DAYS`). Cobrança manual por Pix. Se mudar um valor, edite só `plan.ts`; o
site, o painel e o kit de prospecção precisam seguir a mesma tabela.

## Contas de teste e cobrança
- Toda barbearia nova nasce com 14 dias de teste (padrão da coluna `trial_ends_at`).
- No `/superadmin` o dono do sistema registra o pagamento (plano e vencimento), estende o teste e
  suspende ou reativa a barbearia.

## Hospedagem antes da primeira cobrança
Os Termos da Vercel (seção 4, "Hobby Plan") dizem: "You shall only use the Services under a Hobby
plan for your personal or non-commercial use", e que a Vercel pode desativar projetos do plano
Hobby com ou sem aviso. Cobrar de barbearias é uso comercial. Por isso:

1. Demonstração e teste de 14 dias podem rodar no plano grátis.
2. **Antes do primeiro Pix**, migrar para o Vercel Pro (cerca de US$ 20 por mês) ou para outra
   hospedagem que permita uso comercial.
3. Quatro barbearias no plano Individual de fundador (4 × R$ 29,90 = R$ 119,60) cobrem esse custo;
   três (R$ 89,70) não cobrem.

## Proteção dos formulários públicos
O agendamento, a lista de espera, o cadastro de cliente, o cadastro de barbearia e o "esqueci a
senha" têm campo-isca, Turnstile (ativo em produção) e limite por IP (`src/lib/rate-limit.ts`). O
limite é por IP: várias pessoas no mesmo Wi-Fi da barbearia dividem o mesmo limite, então o teste
presencial no celular dele pode usar a rede móvel.
