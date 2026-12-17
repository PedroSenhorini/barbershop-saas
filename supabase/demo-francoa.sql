-- ============================================================================
-- Demonstração personalizada: Françoa Barbearia (Londrina/PR).
-- Rode no SQL Editor do Supabase (depois do schema.sql). Cria a página
--   /francoa-barbearia
-- Nome, endereço e Instagram vêm do perfil público (@francoabarbearia); o
-- telefone é o que respondeu no WhatsApp em 17/12/2026. Horários, preços,
-- serviços e equipe são EXEMPLOS (o perfil não informa o horário). Os nomes dos
-- serviços seguem os destaques do perfil (Cabelo e Barba, Adolescente, Corte kids).
-- Os barbeiros ficam sem senha utilizável (ninguém consegue entrar). Rode UMA vez.
-- Para remover depois:
--   delete from public.barbershops where slug = 'francoa-barbearia';
--   delete from auth.users where email like '%@francoa.demo-lead.invalid';
-- ============================================================================

-- Barbearia ------------------------------------------------------------------
insert into public.barbershops (id, name, slug, phone, address, instagram, about, weekly_hours, trial_ends_at)
values (
  'a8a8a8a8-0000-4000-8000-000000000001',
  'Françoa Barbearia',
  'francoa-barbearia',
  '5543988178912',
  'Av. Bento Amaral Monteiro, 1655 — Jardim Strass, Londrina/PR',
  'francoabarbearia',
  'Escolha o serviço e o horário livre, sem precisar chamar no WhatsApp.',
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
  ('a8a8a8a8-0000-4000-8000-000000000011', 'b1@francoa.demo-lead.invalid'),
  ('a8a8a8a8-0000-4000-8000-000000000012', 'b2@francoa.demo-lead.invalid')
) as v (id, email)
on conflict (id) do nothing;

update auth.users set
  email_change = coalesce(email_change, ''),
  email_change_token_new = coalesce(email_change_token_new, ''),
  email_change_token_current = coalesce(email_change_token_current, ''),
  phone_change = coalesce(phone_change, ''),
  phone_change_token = coalesce(phone_change_token, ''),
  reauthentication_token = coalesce(reauthentication_token, '')
where email like '%@francoa.demo-lead.invalid';

insert into public.users (id, barbershop_id, full_name, role, active, takes_appointments)
values
  ('a8a8a8a8-0000-4000-8000-000000000011', 'a8a8a8a8-0000-4000-8000-000000000001', 'Barbeiro 1', 'barber', true, true),
  ('a8a8a8a8-0000-4000-8000-000000000012', 'a8a8a8a8-0000-4000-8000-000000000001', 'Barbeiro 2', 'barber', true, true)
on conflict (id) do nothing;

-- Serviços de exemplo ---------------------------------------------------------
insert into public.services (id, barbershop_id, name, description, price, duration_minutes)
select md5(b.id::text || s.name)::uuid, b.id, s.name, s.description, s.price, s.minutes
from public.barbershops b
cross join (values
  ('Corte Masculino', 'Corte na tesoura ou máquina, com acabamento.', 45.00, 30),
  ('Cabelo e Barba', 'Combo completo de corte e barba com toalha quente.', 70.00, 60),
  ('Barba', 'Barba desenhada com toalha quente.', 35.00, 30),
  ('Adolescente', 'Corte para adolescentes.', 40.00, 30),
  ('Corte Kids', 'Corte infantil.', 35.00, 30)
) as s (name, description, price, minutes)
where b.slug = 'francoa-barbearia'
on conflict (id) do nothing;
