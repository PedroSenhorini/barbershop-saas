# Sinal contra falta — design curto

## Intenção
Barbeiro perde dinheiro com cliente que marca e não aparece. Cobrar um sinal por Pix de quem **já faltou** faz esse cliente pensar duas vezes, sem afastar cliente novo. Público: barbeiros que usam só celular e WhatsApp, sem conta em gateway.

## Objetivos
- A barbearia define o valor do sinal e a chave Pix (Ajustes).
- No agendamento público, se o telefone informado já tem falta registrada naquela barbearia, a tela de sucesso pede o sinal (valor + chave copiável + botão de enviar comprovante pelo WhatsApp).
- O painel mostra "Sinal pendente" no agendamento e um botão "Sinal recebido" (1 toque).
- Quem nunca faltou agenda exatamente como hoje.

## Não objetivos
- Sem gateway, sem webhook, sem confirmação automática do Pix.
- Sem "Pix copia e cola" com valor embutido (v1 mostra chave + valor; copia e cola fica para depois).
- Sem expiração automática: agendamento público já nasce "solicitado" e o barbeiro só confirma quando o sinal chegar. O horário fica segurado até ele confirmar ou cancelar.
- Sem regra "para todos os clientes" nem percentual (decisão: só quem já faltou, valor fixo em R$).
- Agendamentos criados pelo painel não pedem sinal.
- Sem lançamento automático do sinal no financeiro (ver "Dinheiro").

## Anti-objetivos
- Cliente novo ou sem falta nunca vê pedido de sinal.
- O sistema nunca diz que o pagamento foi confirmado sozinho.

## Abordagens consideradas
1. **Pix manual, só para quem já faltou (escolhida pelo Pedro).** Zero integração, rápido, sem taxa; confirmação manual.
2. Gateway automático (Mercado Pago/Asaas). Confirma sozinho, mas exige conta, taxa e webhook; fora do escopo.
3. Sinal para todos com prazo e expiração. Mais fricção para cliente novo; descartado.

## Design
**Banco (migração em `supabase/schema.sql`, idempotente):**
- `barbershops.deposit_amount numeric(10,2)` (nulo ou 0 = recurso desligado) e `barbershops.pix_key text`.
- `appointments.deposit_amount numeric(10,2)` e `appointments.deposit_paid_at timestamptz`.

**Regra (função pura testável em `src/lib/deposit.ts`):** exige sinal quando `deposit_amount > 0`, existe `pix_key` e o cliente (mesmo telefone, só dígitos, mesma barbearia) tem ao menos 1 agendamento `faltou`. Consulta no servidor (service role), em `createAppointment`.

**Fluxo público:** `createAppointment` grava `deposit_amount` no agendamento quando a regra pede e devolve `{ deposit: { amount, pixKey } }`. A tela de sucesso mostra o bloco do sinal acima do link pessoal; o botão abre WhatsApp da barbearia com mensagem pronta ("Fiz o Pix do sinal de R$ X"). A página `/h/[token]` repete o bloco enquanto `deposit_paid_at` for nulo.

**Painel:** selo "Sinal R$ X pendente" no cartão do agendamento; ação "Sinal recebido" grava `deposit_paid_at` (só equipe da barbearia). Ajustes ganha dois campos: valor do sinal e chave Pix.

**Dinheiro:** v1 não lança o sinal no caixa. Ao finalizar, o painel avisa "sinal de R$ X já recebido" para o barbeiro cobrar só a diferença. Se o cliente faltar de novo, o barbeiro registra o sinal como entrada avulsa já existente no financeiro (a confirmar o ponto de entrada em `financeiro/extra-income.ts` no plano).

## Limites conhecidos
- Quem troca de telefone escapa da regra.
- O horário fica segurado por pedido sem sinal até o barbeiro agir.

## Para o plano
Testes (Vitest) da regra: sem falta, com falta, recurso desligado, sem chave Pix, telefone com máscara. Atualizar `types.ts`. Rodar a migração no Supabase só com autorização do Pedro.
