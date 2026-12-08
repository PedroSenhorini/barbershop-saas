-- Rodar no SQL Editor DEPOIS de publicar o código desta versão no site.
-- (Já está incluído no schema.sql.)
begin;

-- Sem leitura anônima: as páginas públicas leem pelo servidor (service role).
-- Antes, a anon key listava os serviços e preços de TODAS as barbearias.
drop policy if exists "Servicos ativos sao publicos" on public.services;
drop policy if exists "Equipe ve servicos da propria barbearia" on public.services;
create policy "Equipe ve servicos da propria barbearia"
  on public.services for select
  using (barbershop_id = public.current_barbershop_id());

-- ============================================================================
-- Endurecimento: a sessão de quem está logado fala direto com a API do banco,
-- sem passar pelas telas. Cada um só escreve o que o app realmente escreve.
-- Fica no fim do arquivo porque ajusta policies criadas acima.
-- ============================================================================

-- Equipe: criar e remover pessoas é só pelo servidor (service role), que antes
-- confere quem pede. Sem isso, o dono podia inserir qualquer login na equipe e
-- depois trocar a senha dele.
drop policy if exists "Dono adiciona funcionario" on public.users;
drop policy if exists "Dono remove funcionario" on public.users;
revoke insert, update, delete on public.users from anon, authenticated;
grant update (takes_appointments, commission_percent, product_commission_percent, monthly_goal)
  on public.users to authenticated;

-- Agendamentos: o painel só muda situação e pagamento.
revoke update on public.appointments from anon, authenticated;
grant update (status, payment_method, amount_paid) on public.appointments to authenticated;

-- Cashback: o barbeiro só desconta saldo. Antes podia criar crédito com
-- reason = 'ajuste'.
drop policy if exists "Staff lanca uso de cashback" on public.cashback_entries;
create policy "Staff lanca uso de cashback"
  on public.cashback_entries for insert
  with check (
    barbershop_id = public.current_barbershop_id()
    and created_by = auth.uid()
    and ((reason = 'uso' and amount < 0) or (reason = 'ajuste' and public.is_owner()))
    and exists (
      select 1 from public.customers c
      where c.id = cashback_entries.customer_id and c.barbershop_id = cashback_entries.barbershop_id
    )
  );

-- Clube: o barbeiro vende, cancela e recebe; apagar assinatura ou apagar e
-- alterar pagamento (o dinheiro que entrou) é só do dono.
drop policy if exists "Staff gerencia assinaturas" on public.club_subscriptions;
drop policy if exists "Staff ve assinaturas" on public.club_subscriptions;
drop policy if exists "Staff cria assinaturas" on public.club_subscriptions;
drop policy if exists "Staff atualiza assinaturas" on public.club_subscriptions;
drop policy if exists "Dono apaga assinaturas" on public.club_subscriptions;
create policy "Staff ve assinaturas"
  on public.club_subscriptions for select
  using (barbershop_id = public.current_barbershop_id());
create policy "Staff cria assinaturas"
  on public.club_subscriptions for insert
  with check (
    barbershop_id = public.current_barbershop_id()
    and exists (
      select 1 from public.customers c
      where c.id = club_subscriptions.customer_id and c.barbershop_id = club_subscriptions.barbershop_id
    )
    and exists (
      select 1 from public.club_plans p
      where p.id = club_subscriptions.plan_id and p.barbershop_id = club_subscriptions.barbershop_id
    )
  );
create policy "Staff atualiza assinaturas"
  on public.club_subscriptions for update
  using (barbershop_id = public.current_barbershop_id());
create policy "Dono apaga assinaturas"
  on public.club_subscriptions for delete
  using (barbershop_id = public.current_barbershop_id() and public.is_owner());
revoke update on public.club_subscriptions from anon, authenticated;
grant update (status, canceled_on, next_due_on) on public.club_subscriptions to authenticated;

drop policy if exists "Staff gerencia pagamentos do clube" on public.club_payments;
drop policy if exists "Staff ve pagamentos do clube" on public.club_payments;
drop policy if exists "Staff registra pagamentos do clube" on public.club_payments;
drop policy if exists "Dono gerencia pagamentos do clube" on public.club_payments;
create policy "Staff ve pagamentos do clube"
  on public.club_payments for select
  using (barbershop_id = public.current_barbershop_id());
create policy "Staff registra pagamentos do clube"
  on public.club_payments for insert
  with check (
    barbershop_id = public.current_barbershop_id()
    and exists (
      select 1 from public.club_subscriptions s
      where s.id = club_payments.subscription_id and s.barbershop_id = club_payments.barbershop_id
    )
  );
create policy "Dono gerencia pagamentos do clube"
  on public.club_payments for all
  using (barbershop_id = public.current_barbershop_id() and public.is_owner())
  with check (barbershop_id = public.current_barbershop_id() and public.is_owner());

commit;
