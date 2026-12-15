-- ============================================================================
-- Demonstrações personalizadas, rodada 2: Retrô230, Cadeira de Barbeiro,
-- JW Hair, Hebreus, The Barber (Pinheiral) e Club Hair (Maceió).
-- Rode no SQL Editor do Supabase (depois do schema.sql). Cria as páginas
--   /retro230-barbearia  /cadeira-de-barbeiro  /jw-hair-barbearia
--   /barbearia-hebreus   /the-barber-pinheiral /club-hair-barbearia
-- Nome, telefone e endereço vêm dos perfis públicos. Horários reais só onde o
-- perfil informa (Retrô230, JW Hair, The Barber); nos demais são EXEMPLO.
-- Preços, serviços e equipe são EXEMPLOS. Os barbeiros ficam sem senha
-- utilizável (ninguém consegue entrar). Rode UMA vez.
-- Para remover depois:
--   delete from public.barbershops where slug in ('retro230-barbearia','cadeira-de-barbeiro','jw-hair-barbearia','barbearia-hebreus','the-barber-pinheiral','club-hair-barbearia');
--   delete from auth.users where email like '%@demo-lead.invalid';
-- ============================================================================

-- Barbearias -----------------------------------------------------------------
insert into public.barbershops (id, name, slug, phone, address, instagram, about, weekly_hours, trial_ends_at)
select v.id::uuid, v.name, v.slug, v.phone, v.address, v.instagram, v.about, v.hours::jsonb, now() + interval '60 days'
from (values
  ('eeeeeeee-0000-4000-8000-000000000001', 'Retrô230 Barbearia', 'retro230-barbearia', '5594992100230',
   'Av. Minas Gerais, Novo Horizonte — Sala A', 'retro230barbearia',
   'Escolha o serviço e o horário livre, sem precisar chamar no WhatsApp.',
   '[null,
     {"open":"12:00","close":"20:00","breakStart":null,"breakEnd":null},
     {"open":"12:00","close":"20:00","breakStart":null,"breakEnd":null},
     {"open":"12:00","close":"20:00","breakStart":null,"breakEnd":null},
     {"open":"12:00","close":"20:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null}]'),
  ('ffffffff-0000-4000-8000-000000000001', 'Barbearia Cadeira de Barbeiro', 'cadeira-de-barbeiro', '5519981120700',
   'Av. São José dos Campos, 976 — Jd. Nova Europa, Campinas/SP', 'barbearia_cadeira_de_barbeiro',
   'Escolha o serviço e o horário livre, sem precisar chamar no WhatsApp.',
   '[null,
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"17:00","breakStart":null,"breakEnd":null}]'),
  ('abababab-0000-4000-8000-000000000001', 'JW Hair Barbearia', 'jw-hair-barbearia', '5511956392960',
   'Rua Santa Luzia, 251 — Jd. Monte Santo, Cotia/SP', 'barbeariajwhair',
   'Atendemos até as 22h. Marque o horário sozinho, a qualquer hora.',
   '[null,
     {"open":"10:00","close":"22:00","breakStart":null,"breakEnd":null},
     {"open":"10:00","close":"22:00","breakStart":null,"breakEnd":null},
     {"open":"10:00","close":"22:00","breakStart":null,"breakEnd":null},
     {"open":"10:00","close":"22:00","breakStart":null,"breakEnd":null},
     {"open":"10:00","close":"22:00","breakStart":null,"breakEnd":null},
     {"open":"10:00","close":"22:00","breakStart":null,"breakEnd":null}]'),
  ('cdcdcdcd-0000-4000-8000-000000000001', 'Barbearia Hebreus', 'barbearia-hebreus', '5547997295685',
   'R. José Narloch, 1834 — São Luís', 'hebreus.barbearia',
   'Barba, cabelo e tempo de qualidade. Escolha o serviço e o horário livre.',
   '[null,
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"17:00","breakStart":null,"breakEnd":null}]'),
  ('efefefef-0000-4000-8000-000000000001', 'The Barber', 'the-barber-pinheiral', '5524999267008',
   'R. Nini Cambraia, 56 — Pinheiral/RJ', 'barbearia.the.barber',
   'Barbearia de excelência. Escolha o serviço e o horário livre.',
   '[null,
     {"open":"09:00","close":"19:30","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:30","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:30","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:30","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:30","breakStart":null,"breakEnd":null},
     {"open":"09:00","close":"19:30","breakStart":null,"breakEnd":null}]'),
  ('a1a1a1a1-0000-4000-8000-000000000001', 'Club Hair Barbearia', 'club-hair-barbearia', '5582991256239',
   'Maceió Shopping, loja 105-B — Maceió/AL', 'clubhairbarber',
   'Onde estilo encontra experiência. Escolha o serviço e o horário livre.',
   '[null,
     {"open":"10:00","close":"22:00","breakStart":null,"breakEnd":null},
     {"open":"10:00","close":"22:00","breakStart":null,"breakEnd":null},
     {"open":"10:00","close":"22:00","breakStart":null,"breakEnd":null},
     {"open":"10:00","close":"22:00","breakStart":null,"breakEnd":null},
     {"open":"10:00","close":"22:00","breakStart":null,"breakEnd":null},
     {"open":"10:00","close":"22:00","breakStart":null,"breakEnd":null}]')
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
  ('eeeeeeee-0000-4000-8000-000000000011', 'b1@retro230.demo-lead.invalid'),
  ('eeeeeeee-0000-4000-8000-000000000012', 'b2@retro230.demo-lead.invalid'),
  ('ffffffff-0000-4000-8000-000000000011', 'b1@cadeira.demo-lead.invalid'),
  ('abababab-0000-4000-8000-000000000011', 'b1@jwhair.demo-lead.invalid'),
  ('cdcdcdcd-0000-4000-8000-000000000011', 'b1@hebreus.demo-lead.invalid'),
  ('efefefef-0000-4000-8000-000000000011', 'b1@thebarber.demo-lead.invalid'),
  ('a1a1a1a1-0000-4000-8000-000000000011', 'b1@clubhair.demo-lead.invalid')
) as v (id, email)
on conflict (id) do nothing;

update auth.users set
  email_change = coalesce(email_change, ''),
  email_change_token_new = coalesce(email_change_token_new, ''),
  email_change_token_current = coalesce(email_change_token_current, ''),
  phone_change = coalesce(phone_change, ''),
  phone_change_token = coalesce(phone_change_token, ''),
  reauthentication_token = coalesce(reauthentication_token, '')
where email like '%@demo-lead.invalid';

insert into public.users (id, barbershop_id, full_name, role, active, takes_appointments)
values
  ('eeeeeeee-0000-4000-8000-000000000011', 'eeeeeeee-0000-4000-8000-000000000001', 'Barbeiro 1', 'barber', true, true),
  ('eeeeeeee-0000-4000-8000-000000000012', 'eeeeeeee-0000-4000-8000-000000000001', 'Barbeiro 2', 'barber', true, true),
  ('ffffffff-0000-4000-8000-000000000011', 'ffffffff-0000-4000-8000-000000000001', 'Barbeiro 1', 'barber', true, true),
  ('abababab-0000-4000-8000-000000000011', 'abababab-0000-4000-8000-000000000001', 'Barbeiro 1', 'barber', true, true),
  ('cdcdcdcd-0000-4000-8000-000000000011', 'cdcdcdcd-0000-4000-8000-000000000001', 'Barbeiro 1', 'barber', true, true),
  ('efefefef-0000-4000-8000-000000000011', 'efefefef-0000-4000-8000-000000000001', 'Barbeiro 1', 'barber', true, true),
  ('a1a1a1a1-0000-4000-8000-000000000011', 'a1a1a1a1-0000-4000-8000-000000000001', 'Barbeiro 1', 'barber', true, true)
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
where b.slug in ('retro230-barbearia','cadeira-de-barbeiro','jw-hair-barbearia','barbearia-hebreus','the-barber-pinheiral','club-hair-barbearia')
on conflict (id) do nothing;
