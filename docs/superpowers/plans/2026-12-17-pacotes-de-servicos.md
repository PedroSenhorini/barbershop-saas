# Pacotes de serviços Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O barbeiro vende ao cliente um pacote pré-pago de um serviço (ex.: "4 cortes por R$ 160", validade opcional) e baixa uma sessão cada vez que finaliza um atendimento daquele cliente e serviço.

**Architecture:** Segue o padrão do Clube: tabelas novas com RLS, regras puras em `src/lib/packages.ts` (testadas no Vitest), server actions em `src/app/(admin)/admin/pacotes/`. O dinheiro entra na **venda** do pacote (como `club_payments`). Cada uso é um atendimento finalizado com `payment_method = 'pacote'` e `customer_package_id` preenchido; o saldo é **derivado** (sessões compradas − atendimentos finalizados ligados ao pacote), então desfazer uma finalização devolve a sessão sozinho. O uso grava `amount_paid = valor por sessão` para a comissão do barbeiro funcionar, mas não entra no caixa nem no faturamento (a receita já entrou na venda).

**Tech Stack:** Next.js 16 (App Router, server actions), Supabase (Postgres + RLS + RPC), TypeScript, Vitest. Antes de escrever código Next, ler o guia correspondente em `node_modules/next/dist/docs/` (regra do `AGENTS.md`).

**Spec:** Sem documento de spec. Origem: análise de concorrentes em `C:/Users/pedro/Downloads/Vault-Pedro/30-Projetos/Agenda-barbearias.md` (seção "Análise de concorrentes, 17/12/2026") e a conversa de 17/12/2026. Decisões abertas estão em "Decisões do Pedro" abaixo.

## Global Constraints

- Textos da interface em português do Brasil, tom simples, sem jargão (público: barbeiro que só usa celular).
- Dinheiro em `numeric(10, 2)`; arredondar a centavos com `Math.round(x * 100) / 100`.
- Toda tabela nova: `enable row level security`, políticas por `barbershop_id = public.current_barbershop_id()`; só o dono cria/edita modelos (`public.is_owner()`), equipe vende (igual ao Clube).
- Sem pagamento do pacote no fiado nesta versão: a venda é sempre dinheiro, Pix ou cartão.
- Arquivos do repo usam CRLF (exceto `src/lib/supabase/types.ts`, que é LF): preservar a terminação de linha de cada arquivo ao editar.
- Não commitar sem pedido do Pedro; mensagens de commit em português (Conventional Commits) **sem Claude como coautor**; usar `git add src` ou caminhos entre aspas por causa dos parênteses de `(admin)`/`(client)`.
- Mudanças no banco só rodam no Supabase com autorização explícita do Pedro, por execução (SQL Editor do projeto).
- Não tocar em `mobile/`.
- Rodar ao fim de cada tarefa: `npm run lint`, `npx tsc --noEmit`, `npm test`.

## Decisões do Pedro (responder antes de começar; defaults propostos)

1. **Um pacote vale para um serviço só** (ex.: "Corte"). Combo é outro serviço. Default: sim.
2. **Validade:** opcional, em dias, contada da data da venda, inclusive no último dia. Default: opcional.
3. **Comissão:** o barbeiro recebe comissão sobre o valor por sessão (`preço ÷ sessões`) quando a sessão é usada, não na venda. Default: sim.
4. **Pagamento do pacote:** só à vista (dinheiro/Pix/cartão). Default: sim.
5. **Cancelar pacote:** só encerra o saldo; devolução do dinheiro é combinada fora do sistema. Default: sim.

## Review Focus

Entradas que o texto do pedido não cobre e que mais provavelmente quebram, da mais provável para a menos:

1. Cliente com dois pacotes ativos do mesmo serviço: usar primeiro o que vence antes (sem validade por último). Teste em `packages.test.ts`.
2. Pacote vencido ou com saldo zero não pode ser usado, mesmo que a tela esteja desatualizada (a RPC confere). Teste em `packages.test.ts` e verificação SQL.
3. Desfazer a finalização (voltar para confirmado) devolve a sessão e limpa o vínculo; finalizar de novo com Pix não deixa o vínculo antigo. Verificação SQL.
4. Duas finalizações ao mesmo tempo na última sessão: só uma passa (trava de linha na RPC). Verificação SQL.
5. Serviço do atendimento diferente do serviço do pacote, ou pacote de outro cliente/barbearia: recusado. Verificação SQL.
6. Pacote cancelado some das opções e o saldo restante não aparece como receita.
7. Preço que não divide certo (R$ 100 em 3 sessões): valor por sessão arredondado a centavos, sem quebrar relatórios.
8. Atendimento já finalizado em Pix (ou cancelado/faltou) não pode ser sobrescrito pela RPC de uso; senão o cashback do Pix fica e a receita é contada duas vezes. Verificação SQL.
9. Validade no fuso da barbearia: às 22h em Brasília (já é o dia seguinte em UTC) o pacote que vence hoje ainda vale. Verificação SQL com data local passada pela aplicação.
10. Chamada direta à API gravando `payment_method='pacote'` sem vínculo é recusada pelo banco (check). Verificação SQL.
11. Remover um barbeiro que vendeu pacotes, apagar um serviço com pacote vendido e excluir a barbearia inteira continuam funcionando. Verificação SQL.
12. Usar o pacote em atendimento que já está em conflito de horário devolve a mensagem de conflito, não um erro genérico.

---

## File Structure

| Arquivo | Responsabilidade |
|---|---|
| `supabase/schema.sql` (modificar, no fim, antes do bloco de endurecimento) | tabelas `service_packages`, `customer_packages`, coluna `appointments.customer_package_id`, check de `payment_method`, RLS, RPCs `sell_package` e `finish_with_package`, trigger que limpa o vínculo |
| `src/lib/packages.ts` (criar) | regras puras: saldo, vencimento, valor por sessão, escolha do pacote a usar |
| `src/lib/packages.test.ts` (criar) | testes das regras acima |
| `src/lib/supabase/types.ts` (modificar) | `PaymentMethod` ganha `"pacote"`; tipos `ServicePackage`, `CustomerPackage`; entradas em `Database` |
| `src/lib/finance.ts` (modificar) | rótulo e opção "Pacote" |
| `src/lib/reports.ts`, `src/app/(admin)/admin/financeiro/page.tsx`, `src/app/(admin)/admin/relatorios/page.tsx`, `src/app/(admin)/admin/agenda.tsx` (modificar) | uso de pacote não conta como receita/caixa em nenhum total |
| `src/app/(admin)/admin/financeiro/extra-income.ts` (modificar) | vendas de pacote entram no caixa pelo dia da venda |
| `src/app/(admin)/admin/pacotes/{page.tsx,actions.ts}` (criar) | lista de pacotes vendidos, venda e cancelamento |
| `src/app/(admin)/admin/pacotes/modelos/page.tsx` (criar) | cadastro dos modelos (só dono) |
| `src/lib/nav.ts` (modificar) | itens de menu |
| `src/app/(admin)/admin/{page.tsx,appointment-parts.tsx,actions.ts}` (modificar) | opção "Pacote" ao finalizar |
| `src/app/(admin)/admin/clientes/[id]/page.tsx` (modificar) | mostra pacotes e saldo do cliente |
| `src/lib/changelog.ts` (modificar) | entrada em Novidades |

---

### Task 1: Regras puras dos pacotes

**Files:**
- Create: `src/lib/packages.ts`
- Test: `src/lib/packages.test.ts`

**Interfaces:**
- Produces:
  - `type PackageLike = { id: string; service_id: string; status: "ativo" | "cancelado"; uses_total: number; expires_on: string | null }`
  - `remainingUses(p: { uses_total: number }, used: number): number` (nunca negativo)
  - `isExpired(expiresOn: string | null, todayIso: string): boolean` (vence depois do último dia: `hoje > expires_on`)
  - `unitValue(price: number, usesTotal: number): number` (centavos)
  - `expiryFrom(purchasedOn: string, validityDays: number | null): string | null` (data ISO; `validityDays` dias depois, `null` se sem validade)
  - `pickPackageToUse<T extends PackageLike>(packages: T[], usedById: Record<string, number>, serviceId: string, todayIso: string): T | null`

- [ ] **Step 1: Write the failing tests** in `src/lib/packages.test.ts` (importar de `./packages`):
  - `remainingUses({ uses_total: 4 }, 1)` é 3; `remainingUses({ uses_total: 4 }, 9)` é 0.
  - `isExpired("2026-12-20", "2026-12-20")` é `false`; `isExpired("2026-12-20", "2026-12-21")` é `true`; `isExpired(null, "2030-01-01")` é `false`.
  - `unitValue(160, 4)` é 40; `unitValue(100, 3)` é 33.33; `unitValue(0, 4)` é 0.
  - `expiryFrom("2026-12-17", 30)` é `"2027-01-16"`; `expiryFrom("2026-12-17", null)` é `null`.
  - `pickPackageToUse`: com dois pacotes do mesmo serviço, escolhe o que vence antes; sem validade fica por último; ignora cancelado, vencido, saldo zero e serviço diferente; devolve `null` se nada serve.
- [ ] **Step 2: Run** `npx vitest run src/lib/packages.test.ts`. Expected: FAIL (módulo não existe).
- [ ] **Step 3: Implement** `src/lib/packages.ts` com as assinaturas acima. Para datas usar o mesmo estilo de `src/lib/club.ts` (`Date.parse(`${iso}T12:00:00Z`)`), sem depender do fuso do servidor.
- [ ] **Step 4: Run** o mesmo comando. Expected: PASS.
- [ ] **Step 5: Commit** `feat(pacotes): regras de saldo, validade e escolha do pacote`.

---

### Task 2: Banco de dados (tabelas, RLS, RPCs)

**Files:**
- Modify: `supabase/schema.sql` (nova seção "Pacotes de serviços" depois da seção do Clube e **antes** do bloco "Endurecimento", porque o `grant update` de `appointments` fica lá)

**Interfaces:**
- Produces (SQL):
  - `service_packages(id, barbershop_id, service_id → services, name, uses int, price numeric(10,2), validity_days int null, active bool, created_at)` com check `uses between 1 and 60`, `price >= 0`, `validity_days is null or validity_days between 1 and 730`, `length(btrim(name)) between 1 and 60`.
  - `customer_packages(id, barbershop_id, customer_id → customers on delete cascade, package_id → service_packages on delete set null, service_id → services on delete restrict, name text, uses_total int, price numeric(10,2), payment_method text check in ('dinheiro','pix','cartao'), purchased_on date, expires_on date null, status text check in ('ativo','cancelado') default 'ativo', canceled_on date null, sold_by uuid → users on delete set null, created_at)`. Guarda cópia de nome, sessões e preço: editar o modelo não muda quem já comprou. `service_id` com `restrict` é de propósito: o `deleteService` já trata o erro 23503 como "ocultar o serviço" (`servicos/actions.ts`), e `delete_barbershop` apaga tudo em uma instrução e continua passando.
  - `appointments.customer_package_id uuid references customer_packages on delete set null`, com índice `appointments_package_idx on appointments (customer_package_id) where customer_package_id is not null` (a contagem do saldo é por pacote). O check `appointments_payment_check` passa a ser `payment_method is null or payment_method in ('dinheiro','pix','cartao','fiado','plano','pacote')`. **Mudança na implementação:** a regra "`pacote` exige vínculo" ficou no gatilho `guard_package_link` (e não num `check`), porque o `on delete set null` do vínculo seria barrado por um check; o gatilho só dispara em insert/update de `status` ou `payment_method`, então o `set null` passa e a chamada direta à API sem vínculo é recusada.
  - **Todas as funções abaixo são `security definer`, `set search_path = public`**, com `revoke all ... from public, anon` e `grant execute ... to authenticated`, e começam conferindo a barbearia com `public.current_barbershop_id() is distinct from <barbearia do registro>` (nunca `<>`: com sessão sem usuário o retorno é nulo e a checagem passaria). Motivo: `authenticated` não tem insert/update em `customer_packages` nem update na coluna nova de `appointments`.
  - `sell_package(p_customer_id uuid, p_package_id uuid, p_method text, p_purchased_on date) returns uuid`: cliente e modelo da barbearia do usuário, modelo ativo, `p_method` em dinheiro/pix/cartão, `p_purchased_on` no máximo 1 dia antes/depois de hoje (`p_purchased_on` vem da aplicação, no fuso da barbearia); copia os dados do modelo; `expires_on = p_purchased_on + validity_days` (ou null); `sold_by = auth.uid()`.
  - `finish_with_package(p_appointment_id uuid, p_customer_package_id uuid, p_today date) returns void`: primeiro trava o **pacote** (`for update`), depois trava o **atendimento** (`for update`) — sempre nessa ordem. Confere: atendimento e pacote da barbearia do usuário; atendimento com `status in ('solicitado','confirmado','a_caminho','em_andamento')` (nunca `finalizado`, `cancelado` ou `faltou`); pacote `ativo`; `p_today <= expires_on` quando há validade (`p_today` é a data local da barbearia, calculada pela aplicação); mesmo `service_id` e mesmo `customer_id` do atendimento; saldo > 0 (`uses_total` − atendimentos `finalizado` ligados ao pacote). Então grava no atendimento, num único UPDATE: `status='finalizado'`, `payment_method='pacote'`, `amount_paid=round(price/uses_total, 2)`, `customer_package_id`. Erros do banco (inclusive o de conflito de horário `23P01`) sobem sem serem trocados por mensagem genérica.
  - `cancel_package(p_id uuid, p_today date) returns void`: marca `cancelado` e `canceled_on = p_today`; não mexe em atendimentos já marcados (eles só deixam de poder usar o pacote).
  - Trigger `clear_package_link` (**before update of status, payment_method** em `appointments`; olha só `new`): se `new.status <> 'finalizado'` ou `new.payment_method is distinct from 'pacote'`, faz `new.customer_package_id := null`. É BEFORE, então não conflita com `apply_cashback` (AFTER) e a constraint é avaliada depois dele.
  - RLS: leitura de `customer_packages` e `service_packages` para a equipe; escrita de `service_packages` só do dono; `customer_packages` sem insert/update/delete para `authenticated` (só pelas funções acima).

- [ ] **Step 1: Escrever o SQL** da seção, idempotente (`create table if not exists`, `drop policy if exists`, `create or replace function`), no mesmo estilo das seções do Clube e das vendas.
- [ ] **Step 2: Verificação** — com autorização do Pedro, rodar a seção no SQL Editor do Supabase e conferir cada ponto do Review Focus 2–5 com um script SQL de verificação (criar dados de teste com prefixo `teste-pacote`, executar, apagar ao fim). Resultados esperados:
  - `finish_with_package` com pacote vencido, cancelado, saldo zero, serviço diferente, cliente diferente ou atendimento de outra barbearia: erro.
  - `finish_with_package` em atendimento já `finalizado` (Pix), `cancelado` ou `faltou`: erro, e o `amount_paid` e o cashback do Pix ficam intactos.
  - Pacote que vence em `2026-12-20`: com `p_today = 2026-12-20` passa; com `2026-12-21` falha.
  - Finalizar a última sessão duas vezes em transações simultâneas: só uma passa.
  - Voltar o atendimento para `confirmado`: `customer_package_id` fica `null` e o saldo volta a aumentar; finalizar de novo com Pix não deixa vínculo.
  - `update appointments set payment_method='pacote' ... ` direto, sem vínculo: viola o check.
  - Remover um usuário que vendeu pacote, apagar serviço com pacote (erro 23503, tratado como ocultar) e `delete_barbershop` com pacotes: funcionam como descrito.
  - `select count(*) from information_schema.table_privileges where grantee='authenticated' and table_name='customer_packages' and privilege_type in ('INSERT','UPDATE','DELETE')` retorna 0.
- [ ] **Step 3: Commit** `feat(pacotes): tabelas, regras de acesso e funções no banco`.

---

### Task 3: Tipos, rótulos e relatórios

**Files:**
- Modify: `src/lib/supabase/types.ts`, `src/lib/finance.ts`, `src/lib/reports.ts`, `src/app/(admin)/admin/financeiro/page.tsx`, `src/app/(admin)/admin/financeiro/extra-income.ts`, `src/app/(admin)/admin/relatorios/page.tsx`, `src/app/(admin)/admin/agenda.tsx`
- Test: `src/lib/reports.test.ts`

**Interfaces:**
- Consumes: Task 2 (nomes de tabelas e colunas).
- Produces:
  - `PaymentMethod` inclui `"pacote"`; `PAYMENT_LABEL.pacote = "Pacote"`; `FINISH_METHODS` **não** inclui `"pacote"` (a opção só aparece no diálogo quando o cliente tem pacote utilizável, Task 5).
  - `Sale` em `types.ts:209` passa a `Exclude<PaymentMethod, "plano" | "pacote">` (senão `extra-income.ts` e `fiado/actions.ts` deixam de compilar).
  - `ExtraIncome` ganha `packages: number` e `total` o inclui.
  - `revenueByMonth` (`reports.ts`) ganha o parâmetro `packageSales: { purchased_on: string; price: number }[]` (depois de `clubPayments`) e `MonthRevenue` ganha o campo `packages: number`, somado ao faturamento do mês da venda.
  - Tipos `ServicePackage` e `CustomerPackage` em `types.ts`, com as entradas correspondentes em `Database`.

- [ ] **Step 1: Write the failing tests** em `src/lib/reports.test.ts`: (a) um atendimento finalizado com `payment_method: "pacote"` e `amount_paid: 40` não soma em faturamento nem em `services` pagos (mesmo tratamento de `"plano"`) e continua contando como atendimento realizado; (b) `revenueByMonth` com uma venda de pacote de R$ 160 em `purchased_on` do mês soma 160 em `packages` e no faturamento desse mês, e não no mês anterior.
- [ ] **Step 2: Run** `npx vitest run src/lib/reports.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** — nos pontos que hoje excluem `"plano"` (`reports.ts` linhas 46 e 74, `relatorios/page.tsx` linha 103, `financeiro/page.tsx` linha 76) excluir também `"pacote"`. Além deles, o plano original esqueceu estes pontos, que somam `paidAmount` sem filtro:
  - `financeiro/page.tsx` ~linha 80: o `Record<PaymentMethod | "sem", number>` ganha a chave `pacote: 0`.
  - `financeiro/page.tsx` ~linhas 160–167 ("Por barbeiro"): usar o mesmo filtro do "Total do dia" (excluir `pacote`), para os dois números não divergirem. `BarberEarnings` (~linha 330) fica como está: soma o valor por sessão para a comissão (decisão 3).
  - `financeiro/page.tsx` ~linha 189: nova linha "Pacotes vendidos" no resumo, com `ExtraIncome.packages`.
  - `agenda.tsx` ~linhas 185–187 ("Recebido" do dia): excluir `pacote` (e `plano`, que já tem o mesmo defeito, mas só se o Pedro aprovar; sem aprovação, excluir só `pacote` e registrar o resto no vault).
  - `relatorios/page.tsx` ~linhas 142–158: atualizar o hint e a nota para citar pacotes vendidos.
  - View `customer_stats.total_spent` (`schema.sql` ~624–627): **não alterar**; decisão registrada: o cliente "gastou" o valor por sessão a cada uso, e a venda do pacote não entra nesse total.
  Em `extra-income.ts` buscar `customer_packages` por `purchased_on` (`select("payment_method, price")`, mesmo `fetchAll`, `.gte/.lt` em `purchased_on` com as datas ISO) e somar em `byMethod` e em `packages`. Em `relatorios/page.tsx` buscar o mesmo e passar a `revenueByMonth`. **Não** mexer em `team-stats.ts`: o uso de pacote cai no ramo `else` e conta como receita do barbeiro para a comissão (decisão 3).
- [ ] **Step 4: Run** `npm test` e `npx tsc --noEmit`. Expected: tudo passa.
- [ ] **Step 5: Commit** `feat(pacotes): pacote nos tipos e fora do faturamento dos atendimentos`.

---

### Task 4: Telas de venda e de modelos

**Files:**
- Create: `src/app/(admin)/admin/pacotes/page.tsx`, `src/app/(admin)/admin/pacotes/actions.ts`, `src/app/(admin)/admin/pacotes/modelos/page.tsx`
- Modify: `src/lib/nav.ts`

**Interfaces:**
- Consumes: Task 1 (`remainingUses`, `isExpired`), Task 2 (RPCs e tabelas). Seguir o padrão de `src/app/(admin)/admin/clube/` (`staffAction`, `money`, `uuidOrNull`, `FormState`, `ActionForm`).
- Produces (server actions em `actions.ts`):
  - `savePackageModel(_prev: FormState, formData: FormData): Promise<FormState>` (só dono; campos `id?`, `name`, `serviceId`, `uses`, `price`, `validityDays?`, `active`)
  - `sellPackage(_prev: FormState, formData: FormData): Promise<FormState>` (campos `customerId`, `packageId`, `method` em dinheiro/pix/cartão; chama `sell_package`)
  - `cancelPackage(_prev: FormState, formData: FormData): Promise<FormState>` (chama `cancel_package`)
  - Todas chamam `revalidatePath` em `/admin/pacotes`, `/admin/financeiro` e `/admin/clientes/<id>`.
  - `sellPackage` passa `p_purchased_on = todayIso(ctx.barbershop.timezone)` e `cancelPackage` passa `p_today` igual (a data vem do fuso da barbearia, nunca do banco). Contra clique duplo na venda: o formulário desabilita o botão enquanto envia (padrão do `ActionForm`); sem índice único, porque duas vendas legítimas iguais no mesmo dia são possíveis.
- Nav: em "Clube" renomear a área para "Clube e pacotes" (hint "Planos mensais e pacotes de sessões."), com `{ href: "/admin/pacotes", label: "Pacotes", icon: Package }` e `{ href: "/admin/pacotes/modelos", label: "Modelos de pacote", ownerOnly: true }`.

- [ ] **Step 1: Ler** `node_modules/next/dist/docs/` sobre server actions e `revalidatePath` e conferir que o padrão do Clube continua válido nesta versão do Next.
- [ ] **Step 2: Implement** `actions.ts` com validação igual à do Clube: nome 2–60 caracteres, sessões inteiras 1–60, preço ≥ 0, validade vazia ou inteira 1–730; mensagens de erro em português. `sellPackage` traduz o erro do banco para "Este modelo não está disponível." / "Não foi possível vender o pacote."
- [ ] **Step 3: Implement** `page.tsx`: lista de pacotes ativos com nome, cliente, saldo (`remainingUses` sobre a contagem de atendimentos finalizados ligados ao pacote, buscada numa consulta única agrupada), vencimento e botão "Cancelar"; formulário "Vender pacote" (cliente, modelo, forma de pagamento). Pacotes vencidos ou zerados ficam numa seção recolhida "Encerrados".
- [ ] **Step 4: Implement** `modelos/page.tsx` (só dono) com lista e formulário, copiando a estrutura de `clube/planos/page.tsx`; o campo serviço lista os serviços ativos.
- [ ] **Step 5: Verificar no navegador** (servidor de desenvolvimento, conta de teste local): cadastrar modelo "4 cortes", vender a um cliente em Pix e ver saldo 4/4, o valor em `/admin/financeiro` no dia da venda e o item no menu. Rodar lint e tsc.
- [ ] **Step 6: Commit** `feat(pacotes): vender pacote e cadastrar modelos`.

---

### Task 5: Usar o pacote ao finalizar o atendimento

**Files:**
- Modify: `src/app/(admin)/admin/page.tsx`, `src/app/(admin)/admin/appointment-parts.tsx`, `src/app/(admin)/admin/actions.ts`, `src/app/(admin)/admin/agenda.tsx` e `board.tsx` (só para repassar a nova prop)

**Interfaces:**
- Consumes: Task 1 (`pickPackageToUse`), Task 2 (`finish_with_package`).
- Produces:
  - Em `actions.ts`: `finishWithPackage(appointmentId: string, customerPackageId: string): Promise<{ error: string } | { success: true }>` — chama a RPC `finish_with_package` passando `p_today = todayIso(ctx.barbershop.timezone)`, traduz os erros conhecidos ("Pacote vencido.", "Pacote sem saldo.", "Este pacote é de outro serviço.", "Este atendimento já foi finalizado.") e, para o conflito de horário (`error.code === "23P01"`), devolve "Esse horário já foi ocupado por outro agendamento." como em `updateAppointmentStatus`; faz `revalidatePath("/admin")` e `"/admin/pacotes"`.
  - Em `page.tsx`: buscar os pacotes `ativo` dos clientes dos atendimentos do dia e as contagens de uso numa consulta, e passar adiante um mapa `packageByAppointment: Record<string, { id: string; name: string; remaining: number }>` já resolvido com `pickPackageToUse`.
  - `FinishButton` recebe `pkg?: { id: string; name: string; remaining: number }`; quando existe, mostra o botão "Pacote" ("Usar pacote: sobram N") ao lado das outras formas; escolher esse botão desabilita o campo de valor e finaliza chamando `finishWithPackage`.

- [ ] **Step 1: Implement** a busca em `page.tsx` e a passagem da prop até `FinishButton` (`agenda.tsx` e `board.tsx` só repassam).
- [ ] **Step 2: Implement** `finishWithPackage` e o botão "Pacote" no diálogo; `PAYMENT_LABEL`/`PAYMENT_ICON` ganham a entrada `pacote` (ícone `Package`).
- [ ] **Step 3: Verificar no navegador:** cliente com pacote 4/4 e atendimento de corte → finalizar com "Pacote" → saldo 3/4, o caixa do dia não muda; desfazer a finalização → saldo volta a 4/4; cliente sem pacote ou serviço diferente → botão não aparece.
- [ ] **Step 4: Commit** `feat(pacotes): usar o pacote ao finalizar o atendimento`.

---

### Task 6: Cliente, novidades e registro

**Files:**
- Modify: `src/app/(admin)/admin/clientes/[id]/page.tsx`, `src/lib/changelog.ts`
- Docs: vault `C:/Users/pedro/Downloads/Vault-Pedro/30-Projetos/Agenda-barbearias.md`

- [ ] **Step 1: Implement** em `clientes/[id]/page.tsx` um bloco "Pacotes" com saldo, vencimento e atalho para `/admin/pacotes` (mesmo padrão do bloco do Clube nas linhas 57–66).
- [ ] **Step 2: Implement** entrada em `changelog.ts` descrevendo pacotes em uma frase simples.
- [ ] **Step 3: Rodar** `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`. Expected: todos passam.
- [ ] **Step 4: Registrar no vault** o que foi feito e o que não foi testado (celular real, Safari); **não** anunciar pacotes na landing antes de o Pedro ver funcionando.
- [ ] **Step 5: Commit** `feat(pacotes): pacotes no cadastro do cliente e nas novidades`.

---

## Self-Review

- **Cobertura do pedido:** vender pacote (Tasks 2, 4), baixar sessão ao finalizar (Tasks 2, 5), saldo e validade (Tasks 1, 4, 6), dinheiro no caixa na venda (Task 3), comissão por sessão (Task 3, `team-stats.ts` intocado), cancelamento (Tasks 2, 4). Sem lacunas.
- **Tipos consistentes:** `PackageLike`, `pickPackageToUse`, `finishWithPackage` e `sell_package`/`finish_with_package` aparecem com a mesma assinatura onde são consumidos.
- **Proporção:** o plano descreve decisões, assinaturas e verificações; o corpo do SQL e das telas fica para quem implementa, seguindo os arquivos do Clube como modelo.
- **Fora do escopo (YAGNI):** pacote com vários serviços, pagamento no fiado, cliente ver o saldo pelo link `/h/<token>`, lembrete de pacote perto de vencer. Cada um é uma extensão pequena depois.
