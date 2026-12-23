-- ============================================================================
-- Demonstrações personalizadas: Barbearia Padrão, Barbearia Dias e Chivas
-- Rode no SQL Editor do Supabase (depois do schema.sql). Cria as páginas
--   /barbearia-padrao   /barbearia-dias   /chivas-barbearia
-- com nome, telefone e equipe vistos nos perfis públicos do Instagram.
-- Preços, horários e a equipe da Padrão são EXEMPLOS de demonstração.
-- As contas de barbeiro ficam sem senha utilizável (ninguém consegue entrar).
-- Para remover depois:
--   delete from public.barbershops where slug in ('barbearia-padrao','barbearia-dias','chivas-barbearia');
--   delete from auth.users where email like '%.demo-lead.invalid';
-- ============================================================================

-- Barbearias -----------------------------------------------------------------
insert into public.barbershops (id, name, slug, phone, address, instagram, about, weekly_hours, trial_ends_at)
values
  (
    'bbbbbbbb-0000-4000-8000-000000000001', 'Barbearia Padrão', 'barbearia-padrao',
    '41996869789', null, 'abarbearia.padrao',
    'Barbearia clássica com ambiente familiar. Escolha o serviço e o horário livre, sem precisar chamar no WhatsApp.',
    '[null,
      {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
      {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
      {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
      {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
      {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
      {"open":"09:00","close":"17:00","breakStart":null,"breakEnd":null}]'::jsonb,
    now() + interval '60 days'
  ),
  (
    'cccccccc-0000-4000-8000-000000000001', 'Barbearia Dias', 'barbearia-dias',
    '15981818361', null, 'diasbarbeariaa',
    'Barba, cabelo e sobrancelha, corte adulto e infantil. Marque o horário e chegue sem esperar na fila.',
    '[null,
      {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
      {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
      {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
      {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
      {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
      {"open":"09:00","close":"17:00","breakStart":null,"breakEnd":null}]'::jsonb,
    now() + interval '60 days'
  ),
  (
    'dddddddd-0000-4000-8000-000000000001', 'Chivas Barbearia', 'chivas-barbearia',
    '47999365389', null, 'chivas_barbearia_',
    'Uma barbearia para grandes homens. Escolha o barbeiro, o serviço e o horário livre.',
    '[null,
      {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
      {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
      {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
      {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
      {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
      {"open":"09:00","close":"17:00","breakStart":null,"breakEnd":null}]'::jsonb,
    now() + interval '60 days'
  )
on conflict (id) do nothing;

-- Barbeiros (auth.users sem senha utilizável) -------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token
)
select
  '00000000-0000-0000-0000-000000000000', v.id::uuid, 'authenticated', 'authenticated', v.email,
  crypt(gen_random_uuid()::text, gen_salt('bf')),
  now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
  now(), now(), '', ''
from (values
  ('bbbbbbbb-0000-4000-8000-000000000011', 'barbeiro1@padrao.demo-lead.invalid'),
  ('cccccccc-0000-4000-8000-000000000011', 'railander@dias.demo-lead.invalid'),
  ('dddddddd-0000-4000-8000-000000000011', 'fernando@chivas.demo-lead.invalid'),
  ('dddddddd-0000-4000-8000-000000000012', 'dilvo@chivas.demo-lead.invalid')
) as v (id, email)
on conflict (id) do nothing;

update auth.users set
  email_change = coalesce(email_change, ''),
  email_change_token_new = coalesce(email_change_token_new, ''),
  email_change_token_current = coalesce(email_change_token_current, ''),
  phone_change = coalesce(phone_change, ''),
  phone_change_token = coalesce(phone_change_token, ''),
  reauthentication_token = coalesce(reauthentication_token, '')
where email like '%.demo-lead.invalid';

insert into public.users (id, barbershop_id, full_name, role, active, takes_appointments)
values
  ('bbbbbbbb-0000-4000-8000-000000000011', 'bbbbbbbb-0000-4000-8000-000000000001', 'Barbeiro 1', 'barber', true, true),
  ('cccccccc-0000-4000-8000-000000000011', 'cccccccc-0000-4000-8000-000000000001', 'Railander', 'barber', true, true),
  ('dddddddd-0000-4000-8000-000000000011', 'dddddddd-0000-4000-8000-000000000001', 'Fernando', 'barber', true, true),
  ('dddddddd-0000-4000-8000-000000000012', 'dddddddd-0000-4000-8000-000000000001', 'Dilvo', 'barber', true, true)
on conflict (id) do nothing;

-- Serviços de exemplo (valores ilustrativos) --------------------------------
insert into public.services (id, barbershop_id, name, description, price, duration_minutes)
values
  -- Padrão
  ('bbbbbbbb-0000-4000-8000-000000000021', 'bbbbbbbb-0000-4000-8000-000000000001', 'Corte Clássico', 'Corte na tesoura ou máquina, com acabamento na navalha.', 45.00, 30),
  ('bbbbbbbb-0000-4000-8000-000000000022', 'bbbbbbbb-0000-4000-8000-000000000001', 'Barba', 'Barba desenhada com toalha quente.', 35.00, 30),
  ('bbbbbbbb-0000-4000-8000-000000000023', 'bbbbbbbb-0000-4000-8000-000000000001', 'Corte + Barba', 'Combo completo de corte e barba.', 70.00, 60),
  ('bbbbbbbb-0000-4000-8000-000000000024', 'bbbbbbbb-0000-4000-8000-000000000001', 'Sobrancelha', 'Design de sobrancelha na navalha.', 20.00, 15),
  -- Dias
  ('cccccccc-0000-4000-8000-000000000021', 'cccccccc-0000-4000-8000-000000000001', 'Corte Adulto', 'Corte masculino com acabamento.', 40.00, 30),
  ('cccccccc-0000-4000-8000-000000000022', 'cccccccc-0000-4000-8000-000000000001', 'Corte Infantil', 'Corte para os pequenos.', 35.00, 30),
  ('cccccccc-0000-4000-8000-000000000023', 'cccccccc-0000-4000-8000-000000000001', 'Barba', 'Barba desenhada com toalha quente.', 30.00, 30),
  ('cccccccc-0000-4000-8000-000000000024', 'cccccccc-0000-4000-8000-000000000001', 'Sobrancelha', 'Design de sobrancelha na navalha.', 15.00, 15),
  ('cccccccc-0000-4000-8000-000000000025', 'cccccccc-0000-4000-8000-000000000001', 'Corte + Barba', 'Combo completo de corte e barba.', 65.00, 60),
  -- Chivas
  ('dddddddd-0000-4000-8000-000000000021', 'dddddddd-0000-4000-8000-000000000001', 'Corte Masculino', 'Corte na tesoura ou máquina, com acabamento.', 50.00, 30),
  ('dddddddd-0000-4000-8000-000000000022', 'dddddddd-0000-4000-8000-000000000001', 'Barba', 'Barba desenhada com toalha quente.', 40.00, 30),
  ('dddddddd-0000-4000-8000-000000000023', 'dddddddd-0000-4000-8000-000000000001', 'Corte + Barba', 'Combo completo de corte e barba.', 80.00, 60),
  ('dddddddd-0000-4000-8000-000000000024', 'dddddddd-0000-4000-8000-000000000001', 'Sobrancelha', 'Design de sobrancelha na navalha.', 20.00, 15)
on conflict (id) do nothing;
