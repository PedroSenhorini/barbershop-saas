# Sinal contra falta — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cobrar sinal por Pix manual de quem já faltou, no agendamento público, com controle no painel.

**Architecture:** Regra pura em `src/lib/deposit.ts`; `book()` em `src/lib/availability.ts` consulta faltas do telefone e grava `appointments.deposit_amount`; telas públicas mostram o bloco do Pix; painel mostra selo e botão "Sinal recebido". Sem gateway, sem expiração.

**Tech Stack:** Next.js 16 (App Router, server actions), Supabase (service role no fluxo público), Vitest, Tailwind/shadcn.

**Spec:** `docs/superpowers/specs/2026-12-18-sinal-contra-falta-design.md`

## Global Constraints

- Antes de escrever código Next novo, ler o guia relevante em `node_modules/next/dist/docs/` (AGENTS.md).
- Textos em pt-BR; moeda via `formatCurrency` (`src/lib/format.ts`); telefone só dígitos (`onlyDigits`).
- Arquivos do repo em CRLF; não converter. Commits em Conventional Commits em português, **sem Co-Authored-By**, sem push.
- Migração só roda no Supabase de produção com autorização explícita do Pedro (Task 7).
- Cliente que nunca faltou: fluxo idêntico ao de hoje. Painel (`fromPanel`) nunca pede sinal.

## Review Focus

- Telefone com máscara/DDI no cadastro vs. dígitos no banco: a regra deve achar a falta (testado na Task 1; `createAppointment` já passa dígitos).
- `deposit_amount` > 0 mas sem `pix_key`: nada é exigido (nunca pedir sinal sem chave).
- Falta de **outra barbearia** não conta: a consulta filtra por `barbershop_id`.
- Agendamento cancelado/remarcado com sinal pendente: o selo some quando o status é `cancelado`/`faltou`.
- Valor do sinal alterado depois do agendamento: vale o valor gravado no agendamento.

---

### Task 1: Regra pura do sinal

**Files:**
- Create: `src/lib/deposit.ts`
- Test: `src/lib/deposit.test.ts`

**Interfaces:**
- Produces: `depositRequired(input: { depositAmount: number | null; pixKey: string | null; priorNoShows: number }): number | null` — devolve o valor do sinal (R$) ou `null` quando não se exige.
- Produces: `depositWhatsAppMessage(a: { customerName: string; amount: number }): string`.

- [ ] **Step 1: Write the failing test** em `deposit.test.ts`: `depositRequired({depositAmount: 20, pixKey: "a@b.com", priorNoShows: 1})` → `20`; com `priorNoShows: 0` → `null`; `depositAmount: 0` → `null`; `depositAmount: null` → `null`; `pixKey: null` ou `"  "` → `null`; `depositAmount: 20.5` → `20.5`. `depositWhatsAppMessage({customerName:"João Silva", amount: 20})` contém "João" e "R$ 20,00" (formato de `formatCurrency`).
- [ ] **Step 2: Run** `npx vitest run src/lib/deposit.test.ts` — Expected: FAIL (módulo não existe).
- [ ] **Step 3: Implement** as duas funções (arredonda a 2 casas; `pixKey` conta só se `trim()` não vazio).
- [ ] **Step 4: Run** o mesmo comando — Expected: PASS.
- [ ] **Step 5: Commit** `feat(sinal): regra de quando exigir sinal` (add `src/lib/deposit.ts src/lib/deposit.test.ts`).

### Task 2: Migração e tipos

**Files:**
- Modify: `supabase/schema.sql` (fim do arquivo), `src/lib/supabase/types.ts` (tipos `Barbershop` e `Appointment`)

**Interfaces:**
- Produces: colunas `barbershops.deposit_amount numeric(10,2)`, `barbershops.pix_key text`, `appointments.deposit_amount numeric(10,2)`, `appointments.deposit_paid_at timestamptz` (todas anuláveis; `alter table … add column if not exists`; check `deposit_amount >= 0` nas duas tabelas). Tipos: `deposit_amount: number | null`, `pix_key: string | null`, `deposit_paid_at: string | null`.

- [ ] **Step 1:** Acrescentar o bloco SQL idempotente em `supabase/schema.sql` (cabeçalho em comentário explicando o recurso, no estilo das seções existentes). **Não executar.**
- [ ] **Step 2:** Atualizar `types.ts` (`Barbershop`: `deposit_amount`, `pix_key`; `Appointment`: `deposit_amount`, `deposit_paid_at`).
- [ ] **Step 3: Run** `npx tsc --noEmit` — Expected: sem erros novos (se algum seed/fixture de teste montar `Barbershop`/`Appointment` completo, adicionar os campos).
- [ ] **Step 4: Commit** `feat(sinal): colunas do sinal no schema e nos tipos`.

### Task 3: Configuração do sinal (valor e chave Pix)

**Files:**
- Modify: `src/app/(admin)/admin/fidelidade/actions.ts` (`saveLoyaltySettings`), `src/app/(admin)/admin/fidelidade/page.tsx`

**Interfaces:**
- Consumes: `text(formData, key)` de `@/lib/action-utils`.
- Produces: campos de formulário `deposit` (R$, vírgula ou ponto, 0 = desligado) e `pixKey`; grava `barbershops.deposit_amount` e `pix_key`.

Minha escolha: reaproveitar a página "Fidelidade e marketing" (já salva configurações da barbearia) em vez de criar tela nova.

- [ ] **Step 1:** Em `saveLoyaltySettings`, ler `deposit` e `pixKey`; validar: `deposit` entre 0 e 500 (mensagem "Sinal entre R$ 0 e R$ 500."), `pixKey` obrigatório (máx. 100 caracteres) quando `deposit > 0` ("Informe a chave Pix para cobrar sinal."); gravar `deposit_amount` (null se 0) e `pix_key` (null se vazio).
- [ ] **Step 2:** Em `page.tsx`, novo `Card` "Sinal contra falta" com `Input` `deposit` (padrão `defaultValue` vindo de `b.deposit_amount`) e `pixKey`, com texto: "Só quem já faltou paga. O cliente vê sua chave Pix ao agendar e manda o comprovante pelo WhatsApp. 0 = desligado."
- [ ] **Step 3: Run** `npx tsc --noEmit` e `npm run lint` — Expected: PASS.
- [ ] **Step 4: Commit** `feat(sinal): configurar valor do sinal e chave Pix`.

### Task 4: Exigir o sinal ao agendar

**Files:**
- Modify: `src/lib/availability.ts` (`book`, `BookingResult`), `src/app/(client)/[slug]/actions.ts` (`createAppointment`)

**Interfaces:**
- Consumes: `depositRequired` (Task 1), colunas da Task 2.
- Produces: `bookAppointment` devolve também `deposit: { amount: number; pixKey: string } | null`; `createAppointment` devolve `{ success: true; barberId; publicToken; deposit: {amount; pixKey} | null }`.

- [ ] **Step 1:** Em `book()`, incluir `deposit_amount, pix_key` no `select` de `barbershops`. Se `!input.fromPanel`, contar faltas: `appointments` com `barbershop_id`, `customer_phone = input.customerPhone`, `status = 'faltou'` (`select("id", { count: "exact", head: true })`, `throwOnError`). Chamar `depositRequired`.
- [ ] **Step 2:** Gravar `deposit_amount` no `insert` quando exigido (senão `null`) e incluir `deposit` no retorno. O caminho do robô (`input.website`) devolve `deposit: null`.
- [ ] **Step 3:** Ajustar os tipos de retorno e quem consome `bookAppointment` (grep `bookAppointment(`) para continuarem compilando.
- [ ] **Step 4: Run** `npx tsc --noEmit` e `npx vitest run` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(sinal): exigir sinal no agendamento de quem já faltou`.

### Task 5: Bloco do Pix nas telas do cliente

**Files:**
- Modify: `src/app/(client)/[slug]/booking-flow.tsx` (estado `deposit`, tela `success`), `src/app/(client)/h/[token]/page.tsx` (select com `deposit_amount, deposit_paid_at` e `pix_key` da barbearia)
- Create: `src/app/(client)/deposit-block.tsx` (componente cliente)

**Interfaces:**
- Produces: `DepositBlock({ amount, pixKey, barbershopPhone, customerName }: {...})` — mostra valor, chave Pix com botão "Copiar chave" (clipboard + `toast`, igual ao `PersonalLink`) e botão "Enviar comprovante" usando `whatsAppLink(barbershopPhone, depositWhatsAppMessage(...))`; sem botão de WhatsApp se a barbearia não tem telefone.

- [ ] **Step 1:** Criar `DepositBlock` (visual igual aos cartões da página, texto: "Para garantir seu horário, faça um Pix de R$ X para a chave abaixo e envie o comprovante.").
- [ ] **Step 2:** `booking-flow.tsx`: guardar `result.deposit` e renderizar `DepositBlock` acima do `PersonalLink` na tela de sucesso; limpar no "Fazer outro agendamento".
- [ ] **Step 3:** `/h/[token]`: se `appt.deposit_amount > 0`, `deposit_paid_at` nulo e status `solicitado` ou `confirmado`, renderizar `DepositBlock`; com `deposit_paid_at`, texto "Sinal recebido. Obrigado!".
- [ ] **Step 4: Run** `npx tsc --noEmit`, `npm run lint`; testar no localhost (servidor `talco-dev`): barbearia com sinal ligado, cliente com falta registrada → bloco aparece; cliente sem falta → não aparece.
- [ ] **Step 5: Commit** `feat(sinal): mostrar o Pix do sinal ao cliente`.

### Task 6: Painel — selo e "Sinal recebido"

**Files:**
- Modify: `src/app/(admin)/admin/appointment-parts.tsx` (novo `DepositTag`), `src/app/(admin)/admin/agenda.tsx` e `src/app/(admin)/admin/board.tsx` (renderizar ao lado de `PaymentTag`), `src/app/(admin)/admin/actions.ts` (nova action)

**Interfaces:**
- Produces: `markDepositPaid(appointmentId: string): Promise<{ success: true } | { error: string }>` — grava `deposit_paid_at = now()` (cliente Supabase com RLS, filtro por id; `revalidatePath("/admin")`). `DepositTag({ a, onPaid }: { a: AppointmentWithRelations; onPaid: () => void })` — oculta se `deposit_amount` nulo/0, status `cancelado`/`faltou`, ou já pago; senão mostra "Sinal R$ X pendente" e botão "Sinal recebido".

- [ ] **Step 1:** Implementar `markDepositPaid` (valida uuid com `zod`, como `finishWithPackage`).
- [ ] **Step 2:** Implementar `DepositTag` (chama a action, `toast` de sucesso/erro) e encaixar em `agenda.tsx` e `board.tsx`. Se já pago, mostrar selo discreto "Sinal pago".
- [ ] **Step 3:** No diálogo de finalizar (`appointment-parts.tsx`), mostrar "Sinal de R$ X já recebido; cobre só a diferença" quando `deposit_paid_at` existir e `deposit_amount > 0` (apenas aviso; não altera caixa).
- [ ] **Step 4: Run** `npx tsc --noEmit`, `npm run lint`, `npx vitest run` — Expected: PASS. Verificar no localhost.
- [ ] **Step 5: Commit** `feat(sinal): selo de sinal pendente e botão de sinal recebido no painel`.

### Task 7: Migração em produção e conferência

- [ ] **Step 1:** Pedir autorização ao Pedro e, com o "pode", executar o SQL da Task 2 no Supabase (`mcp__…__execute_sql`, projeto do Talco; conferir antes com `list_tables` que as colunas ainda não existem).
- [ ] **Step 2:** Conferir as colunas criadas com uma consulta em `information_schema.columns`.
- [ ] **Step 3:** Depois do push e do deploy READY, testar em produção na conta "teste": ligar sinal (R$ 20 + chave de teste), marcar um agendamento como faltou, agendar de novo com o mesmo telefone e ver o bloco do Pix; marcar "Sinal recebido" no painel.
- [ ] **Step 4:** Registrar no vault (`30-Projetos/Agenda-barbearias.md`) que o sinal existe e como funciona.

## Desvio do design
O design previa registrar o sinal como entrada avulsa quando o cliente faltar de novo. Não existe esse recurso hoje (o financeiro só soma vendas, fiado, clube e pacotes), então a v1 só mostra o selo e o aviso ao finalizar; lançar o sinal no caixa fica para uma próxima etapa.
