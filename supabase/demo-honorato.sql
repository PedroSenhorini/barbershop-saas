-- ============================================================================
-- Demonstração personalizada: Honorato Barber Shop
-- Rode no SQL Editor do Supabase (depois do schema.sql). Cria a página
-- /honorato-barber-shop com nome, telefone, endereço e equipe vistos no
-- Instagram da barbearia. Preços e horários são EXEMPLOS de demonstração.
-- Os barbeiros são criados sem senha utilizável (ninguém consegue entrar).
-- Para remover depois:
--   delete from public.barbershops where slug = 'honorato-barber-shop';
--   delete from auth.users where email like '%@demo-honorato.invalid';
-- ============================================================================

insert into public.barbershops (id, name, slug, phone, address, instagram, about, weekly_hours, trial_ends_at)
values (
  'aaaaaaaa-0000-4000-8000-000000000001',
  'Honorato Barber Shop',
  'honorato-barber-shop',
  '34992403803',
  'R. 36, c/ 11 e 9, 901 — Progresso',
  'honoratobarbershop',
  'Barbearia visagista. Escolha o barbeiro, o serviço e o horário livre, sem precisar chamar no WhatsApp.',
  '[
    null,
    {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
    {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
    {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
    {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
    {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
    {"open":"09:00","close":"17:00","breakStart":null,"breakEnd":null}
  ]'::jsonb,
  now() + interval '60 days'
)
on conflict (id) do nothing;

-- Barbeiros (contas sem senha utilizável: o hash vem de um valor aleatório).
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token
)
values
  (
    '00000000-0000-0000-0000-000000000000',
    'aaaaaaaa-0000-4000-8000-000000000011',
    'authenticated', 'authenticated',
    'matheus@demo-honorato.invalid',
    crypt(gen_random_uuid()::text, gen_salt('bf')),
    now(), '{"provider":"email","providers":["email"]}', '{}',
    now(), now(), '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'aaaaaaaa-0000-4000-8000-000000000012',
    'authenticated', 'authenticated',
    'dede@demo-honorato.invalid',
    crypt(gen_random_uuid()::text, gen_salt('bf')),
    now(), '{"provider":"email","providers":["email"]}', '{}',
    now(), now(), '', ''
  )
on conflict (id) do nothing;

update auth.users set
  email_change = coalesce(email_change, ''),
  email_change_token_new = coalesce(email_change_token_new, ''),
  email_change_token_current = coalesce(email_change_token_current, ''),
  phone_change = coalesce(phone_change, ''),
  phone_change_token = coalesce(phone_change_token, ''),
  reauthentication_token = coalesce(reauthentication_token, '')
where email like '%@demo-honorato.invalid';

insert into public.users (id, barbershop_id, full_name, role, active, takes_appointments)
values
  ('aaaaaaaa-0000-4000-8000-000000000011', 'aaaaaaaa-0000-4000-8000-000000000001', 'Matheus', 'barber', true, true),
  ('aaaaaaaa-0000-4000-8000-000000000012', 'aaaaaaaa-0000-4000-8000-000000000001', 'Dedé', 'barber', true, true)
on conflict (id) do nothing;

-- Serviços de exemplo (valores ilustrativos).
insert into public.services (id, barbershop_id, name, description, price, duration_minutes)
values
  ('aaaaaaaa-0000-4000-8000-000000000021', 'aaaaaaaa-0000-4000-8000-000000000001', 'Corte Visagista', 'Corte pensado para o formato do seu rosto.', 50.00, 45),
  ('aaaaaaaa-0000-4000-8000-000000000022', 'aaaaaaaa-0000-4000-8000-000000000001', 'Barba', 'Barba desenhada com toalha quente.', 35.00, 30),
  ('aaaaaaaa-0000-4000-8000-000000000023', 'aaaaaaaa-0000-4000-8000-000000000001', 'Corte + Barba', 'Combo completo de corte e barba.', 80.00, 75),
  ('aaaaaaaa-0000-4000-8000-000000000024', 'aaaaaaaa-0000-4000-8000-000000000001', 'Sobrancelha', 'Design de sobrancelha na navalha.', 20.00, 15)
on conflict (id) do nothing;
