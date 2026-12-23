-- ============================================================================
-- Demonstrações personalizadas, rodada 3: Rota 020, King Razor, JR Barbearia,
-- Main Street, Mister Barba e Barbearia do Maninho.
-- Rode no SQL Editor do Supabase (depois do schema.sql). Cria as páginas
--   /barbearia-rota-020  /king-razor-barbearia  /jr-barbearia-fortaleza
--   /main-street-barbearia  /mister-barba-salvador  /barbearia-do-maninho
-- Nome, telefone e endereço vêm dos perfis públicos (onde o perfil não traz
-- o endereço, vai só a cidade ou região). Horários reais só na JR Barbearia
-- (ter–sáb 10h–19h) e na Main Street (9h às 20h30, dias presumidos seg–sáb);
-- nos demais são EXEMPLO. Preços, serviços e equipe são EXEMPLOS. Os barbeiros
-- ficam sem senha utilizável (ninguém consegue entrar). Rode UMA vez.
-- Para remover depois:
--   delete from public.barbershops where slug in ('barbearia-rota-020','king-razor-barbearia','jr-barbearia-fortaleza','main-street-barbearia','mister-barba-salvador','barbearia-do-maninho');
--   delete from auth.users where email like '%.demo-lead.invalid';
-- ============================================================================

-- Barbearias -----------------------------------------------------------------
insert into public.barbershops (id, name, slug, phone, address, instagram, about, weekly_hours, trial_ends_at)
select v.id::uuid, v.name, v.slug, v.phone, v.address, v.instagram, v.about, v.hours::jsonb, now() + interval '60 days'
from (values
  ('b2b2b2b2-0000-4000-8000-000000000001', 'Barbearia Rota 020', 'barbearia-rota-020', '556198467643',
   'Distrito Federal', 'barbeariarota020',
   'Escolha o serviço e o horário livre, sem precisar chamar no WhatsApp.',
   '[null,
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"17:00","breakStart":null,"breakEnd":null}]'),
  ('c3c3c3c3-0000-4000-8000-000000000001', 'Barbearia King Razor', 'king-razor-barbearia', '5551995786123',
   'Rua Santa Rosa de Lima, 662 — Zona Norte, Porto Alegre/RS', 'barbeariakingrazor',
   'Trabalhamos com horário marcado. Escolha o serviço e o horário livre.',
   '[null,
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"17:00","breakStart":null,"breakEnd":null}]'),
  ('d4d4d4d4-0000-4000-8000-000000000001', 'JR Barbearia', 'jr-barbearia-fortaleza', '5585987186588',
   'Rua Matos Vasconcelos, 1055 — Fortaleza/CE', 'jrandradebarbershop',
   'Sem fila de espera: escolha o horário e chegue na hora.',
   '[null,
     null,
     {"open":"10:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"10:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"10:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"10:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"10:00","close":"19:00","breakStart":null,"breakEnd":null}]'),
  ('e5e5e5e5-0000-4000-8000-000000000001', 'Main Street Barbearia', 'main-street-barbearia', null,
   'Taguatinga — Distrito Federal', 'barbearia_main_street',
   'Barbearia referência em Taguatinga. Escolha o serviço e o horário livre.',
   '[null,
     {"open":"09:00","close":"20:30","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"20:30","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"20:30","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"20:30","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"20:30","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"20:30","breakStart":null,"breakEnd":null}]'),
  ('f6f6f6f6-0000-4000-8000-000000000001', 'Mister Barba', 'mister-barba-salvador', '5571993202774',
   'Ladeira da Barra — Salvador/BA', 'misterbarba_',
   'Escolha o serviço e o horário livre, sem precisar chamar no WhatsApp.',
   '[null,
     {"open":"10:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"10:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"10:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"10:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"10:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"17:00","breakStart":null,"breakEnd":null}]'),
  ('a7a7a7a7-0000-4000-8000-000000000001', 'Barbearia do Maninho', 'barbearia-do-maninho', '5551982910161',
   'Rio Grande do Sul', 'barbearia.domaninho',
   'Escolha o serviço e o horário livre, sem precisar chamar no WhatsApp.',
   '[null,
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"17:00","breakStart":null,"breakEnd":null}]')
) as v (id, name, slug, phone, address, instagram, about, hours)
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
  ('b2b2b2b2-0000-4000-8000-000000000011', 'b1@rota020.demo-lead.invalid'),
  ('c3c3c3c3-0000-4000-8000-000000000011', 'b1@kingrazor.demo-lead.invalid'),
  ('c3c3c3c3-0000-4000-8000-000000000012', 'b2@kingrazor.demo-lead.invalid'),
  ('d4d4d4d4-0000-4000-8000-000000000011', 'b1@jrbarbearia.demo-lead.invalid'),
  ('e5e5e5e5-0000-4000-8000-000000000011', 'b1@mainstreet.demo-lead.invalid'),
  ('e5e5e5e5-0000-4000-8000-000000000012', 'b2@mainstreet.demo-lead.invalid'),
  ('f6f6f6f6-0000-4000-8000-000000000011', 'b1@misterbarba.demo-lead.invalid'),
  ('a7a7a7a7-0000-4000-8000-000000000011', 'b1@maninho.demo-lead.invalid')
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
  ('b2b2b2b2-0000-4000-8000-000000000011', 'b2b2b2b2-0000-4000-8000-000000000001', 'Barbeiro 1', 'barber', true, true),
  ('c3c3c3c3-0000-4000-8000-000000000011', 'c3c3c3c3-0000-4000-8000-000000000001', 'Barbeiro 1', 'barber', true, true),
  ('c3c3c3c3-0000-4000-8000-000000000012', 'c3c3c3c3-0000-4000-8000-000000000001', 'Barbeiro 2', 'barber', true, true),
  ('d4d4d4d4-0000-4000-8000-000000000011', 'd4d4d4d4-0000-4000-8000-000000000001', 'Barbeiro 1', 'barber', true, true),
  ('e5e5e5e5-0000-4000-8000-000000000011', 'e5e5e5e5-0000-4000-8000-000000000001', 'Barbeiro 1', 'barber', true, true),
  ('e5e5e5e5-0000-4000-8000-000000000012', 'e5e5e5e5-0000-4000-8000-000000000001', 'Barbeiro 2', 'barber', true, true),
  ('f6f6f6f6-0000-4000-8000-000000000011', 'f6f6f6f6-0000-4000-8000-000000000001', 'Barbeiro 1', 'barber', true, true),
  ('a7a7a7a7-0000-4000-8000-000000000011', 'a7a7a7a7-0000-4000-8000-000000000001', 'Barbeiro 1', 'barber', true, true)
on conflict (id) do nothing;

-- Serviços de exemplo (mesmo cardápio ilustrativo para as seis) --------------
insert into public.services (id, barbershop_id, name, description, price, duration_minutes)
select md5(b.id::text || s.name)::uuid, b.id, s.name, s.description, s.price, s.minutes
from public.barbershops b
cross join (values
  ('Corte Masculino', 'Corte na tesoura ou máquina, com acabamento.', 45.00, 30),
  ('Barba', 'Barba desenhada com toalha quente.', 35.00, 30),
  ('Corte + Barba', 'Combo completo de corte e barba.', 70.00, 60),
  ('Sobrancelha', 'Design de sobrancelha na navalha.', 20.00, 15)
) as s (name, description, price, minutes)
where b.slug in ('barbearia-rota-020','king-razor-barbearia','jr-barbearia-fortaleza','main-street-barbearia','mister-barba-salvador','barbearia-do-maninho')
on conflict (id) do nothing;
