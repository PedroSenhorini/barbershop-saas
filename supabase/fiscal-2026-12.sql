-- Controle fiscal (tela Controle fiscal). Rodar no SQL Editor ANTES de publicar
-- o código. Só cria tabelas novas; pode rodar mais de uma vez.
-- (Já está incluído no schema.sql.)
begin;

-- ============================================================================
-- Fiscal: só o dono vê e mexe. Fica fora de barbershops porque aquela tabela
-- alimenta a página pública. O Talco não emite nota: aqui fica o controle do
-- que falta emitir e do que já foi emitido no site do governo.
-- ============================================================================
create table if not exists public.fiscal_settings (
  barbershop_id uuid primary key references public.barbershops (id) on delete cascade,
  regime text not null,
  -- "AAAA-MM" em que o CNPJ abriu (o teto do MEI é proporcional nesse ano).
  opened_month text,
  updated_at timestamptz not null default now()
);
alter table public.fiscal_settings drop constraint if exists fiscal_settings_check;
alter table public.fiscal_settings add constraint fiscal_settings_check
  check (
    regime in ('mei', 'simples', 'sem_cnpj')
    and (opened_month is null or opened_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
  );

-- Quanto a barbearia faturou no ano fora do Talco (antes de começar a usar).
create table if not exists public.fiscal_years (
  barbershop_id uuid not null references public.barbershops (id) on delete cascade,
  year integer not null,
  prior_services numeric(12, 2) not null default 0,
  prior_products numeric(12, 2) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (barbershop_id, year)
);
alter table public.fiscal_years drop constraint if exists fiscal_years_check;
alter table public.fiscal_years add constraint fiscal_years_check
  check (year between 2020 and 2100 and prior_services >= 0 and prior_products >= 0);

-- issued_on null = falta emitir. source_id aponta para o atendimento, o
-- pagamento do Clube ou o pacote (sem chave estrangeira: a nota emitida continua
-- registrada mesmo se a origem for apagada). 'mensal' = nota única do mês do MEI.
create table if not exists public.fiscal_notes (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops (id) on delete cascade,
  source_kind text not null,
  source_id uuid,
  month text not null,
  service_date date not null,
  customer_name text,
  amount numeric(12, 2) not null,
  reason text not null,
  number text,
  issued_on date,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.fiscal_notes drop constraint if exists fiscal_notes_check;
alter table public.fiscal_notes add constraint fiscal_notes_check
  check (
    source_kind in ('atendimento', 'clube', 'pacote', 'mensal')
    and (source_kind = 'mensal') = (source_id is null)
    and month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
    and amount > 0
    and reason in ('cnpj', 'pedido', 'normal')
    and (number is null) = (issued_on is null)
    and (number is null or length(number) between 1 and 60)
    and (source_kind <> 'mensal' or issued_on is not null)
  );
-- Um atendimento só tem uma nota, e o mês só tem uma nota única.
create unique index if not exists fiscal_notes_source_idx
  on public.fiscal_notes (barbershop_id, source_kind, source_id) where source_id is not null;
create unique index if not exists fiscal_notes_monthly_idx
  on public.fiscal_notes (barbershop_id, month) where source_kind = 'mensal';
create index if not exists fiscal_notes_month_idx on public.fiscal_notes (barbershop_id, month);

alter table public.fiscal_settings enable row level security;
alter table public.fiscal_years enable row level security;
alter table public.fiscal_notes enable row level security;
revoke all on public.fiscal_settings, public.fiscal_years, public.fiscal_notes from anon;
grant select, insert, update, delete
  on public.fiscal_settings, public.fiscal_years, public.fiscal_notes to authenticated;

drop policy if exists "Dono gerencia situacao fiscal" on public.fiscal_settings;
create policy "Dono gerencia situacao fiscal"
  on public.fiscal_settings for all
  using (barbershop_id = public.current_barbershop_id() and public.is_owner())
  with check (barbershop_id = public.current_barbershop_id() and public.is_owner());

drop policy if exists "Dono gerencia faturamento anterior" on public.fiscal_years;
create policy "Dono gerencia faturamento anterior"
  on public.fiscal_years for all
  using (barbershop_id = public.current_barbershop_id() and public.is_owner())
  with check (barbershop_id = public.current_barbershop_id() and public.is_owner());

drop policy if exists "Dono gerencia notas" on public.fiscal_notes;
create policy "Dono gerencia notas"
  on public.fiscal_notes for all
  using (barbershop_id = public.current_barbershop_id() and public.is_owner())
  with check (barbershop_id = public.current_barbershop_id() and public.is_owner());

commit;
