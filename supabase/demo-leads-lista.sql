-- ============================================================================
-- Demonstrações personalizadas em lote: uma página /<slug> por lead.
-- Rode no SQL Editor do Supabase (depois do schema.sql).
--
-- COMO USAR: edite só a lista "leads" logo abaixo (um lead por linha) e rode o
-- script inteiro. Pode rodar de novo quantas vezes quiser: quem já existe (mesmo
-- slug) é pulado, então basta acrescentar linhas novas.
--
-- Colunas: nome, slug (minúsculo, sem acento, com hífens), telefone (só dígitos,
-- com 55 + DDD), endereço (null se não souber), instagram (sem @, null se não
-- souber). Horários (seg–sex 9–19h, sáb 9–17h), 5 serviços, preços e 2 barbeiros
-- são EXEMPLOS iguais para todos: avise o lead que são de exemplo.
-- Os barbeiros ficam sem senha utilizável (ninguém consegue entrar).
--
-- Para remover uma demo depois (troque o slug):
--   delete from public.barbershops where slug = 'cartolas-barber';
--   delete from auth.users where email like '%@cartolas-barber.demo-lead.invalid';
-- ============================================================================

do $$
declare
  r record;
  bid uuid;
begin
  for r in
    select * from (values
      -- nome,               slug,                 telefone,        endereço,                                                         instagram
      ('Cartolas Barber',    'cartolas-barber',    '5543998638112', null::text,                                                       'cartolasbarber'),
      ('Barbearia Prado',    'barbearia-prado',    '554398391230',  null::text,                                                       'barbeariaprado'),
      ('Junqueira''s Barbearia', 'junqueiras-barbearia', '5543996041109', null::text,                                                  'junqueirasbarbearia'),
      ('Leo Santos Barbearia', 'leo-santos-barbearia', '5543998441995', 'R. Serafim Nunes Diniz, 498 — Centro, Ibiporã/PR',           'leo.santosbarbearia'),
      ('Barbearia GS',        'barbearia-gs',       '5543998659756', 'Av. Interventor Manoel Ribas, 540 — Centro, Rolândia/PR',       'barbeariags9'),
      ('Menchão Barbearia',   'menchao-barbearia',  '5543996131431', 'R. Santos Dumont, 1145 — Centro, Rolândia/PR',                  'menchaobarbearia'),
      ('Gutina Barber',       'gutina-barber',      '5543998200154', 'R. Willie Davids, 1450 — Centro, Rolândia/PR',                  'gutinabarber'),
      ('Big Barbearia',       'big-barbearia',      '5543998464636', 'Av. Saul Elkind, 3319 — Londrina/PR',                           'bigbarbearia'),
      ('Barbearia Zona Sul',  'barbearia-zona-sul', '5543984449236', 'R. Vitória-Régia, 235 — Ouro Branco, Londrina/PR',              'barbearia.zonasul')
      -- ('Nome do Lead', 'slug-do-lead', '5543900000000', 'Rua X, 123 — Bairro, Cidade/PR', 'instagram_do_lead'),
    ) as l (name, slug, phone, address, instagram)
  loop
    -- Já existe? Pula (a Françoa, por exemplo, tem script próprio).
    continue when exists (select 1 from public.barbershops where slug = r.slug);

    bid := md5('demo-lead:' || r.slug)::uuid;

    insert into public.barbershops (id, name, slug, phone, address, instagram, about, weekly_hours, trial_ends_at)
    values (
      bid, r.name, r.slug, r.phone, r.address, r.instagram,
      'Escolha o serviço e o horário livre, sem precisar chamar no WhatsApp.',
      '[null,
        {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
        {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
        {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
        {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
        {"open":"09:00","close":"19:00","breakStart":null,"breakEnd":null},
        {"open":"09:00","close":"17:00","breakStart":null,"breakEnd":null}]'::jsonb,
      now() + interval '60 days'
    );

    -- Barbeiros (auth.users sem senha utilizável)
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, recovery_token,
      email_change, email_change_token_new, email_change_token_current,
      phone_change, phone_change_token, reauthentication_token
    )
    select
      '00000000-0000-0000-0000-000000000000', md5('demo-lead:' || r.slug || ':' || b.n)::uuid,
      'authenticated', 'authenticated', 'b' || b.n || '@' || r.slug || '.demo-lead.invalid',
      crypt(gen_random_uuid()::text, gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
      now(), now(), '', '',
      '', '', '', '', '', ''
    from (values (1), (2)) as b (n);

    insert into public.users (id, barbershop_id, full_name, role, active, takes_appointments)
    select md5('demo-lead:' || r.slug || ':' || b.n)::uuid, bid, 'Barbeiro ' || b.n, 'barber', true, true
    from (values (1), (2)) as b (n);

    -- Serviços de exemplo
    insert into public.services (id, barbershop_id, name, description, price, duration_minutes)
    select md5(bid::text || s.name)::uuid, bid, s.name, s.description, s.price, s.minutes
    from (values
      ('Corte Masculino', 'Corte na tesoura ou máquina, com acabamento.', 45.00, 30),
      ('Cabelo e Barba', 'Combo completo de corte e barba com toalha quente.', 70.00, 60),
      ('Barba', 'Barba desenhada com toalha quente.', 35.00, 30),
      ('Sobrancelha', 'Acabamento da sobrancelha na navalha.', 15.00, 15),
      ('Corte Kids', 'Corte infantil.', 35.00, 30)
    ) as s (name, description, price, minutes);
  end loop;
end $$;

-- Conferência: lista as demos criadas e o endereço de cada uma.
select b.name, '/' || b.slug as pagina, b.phone,
       (select count(*) from public.services s where s.barbershop_id = b.id) as servicos
from public.barbershops b
where exists (
  select 1 from auth.users u
  where u.email = 'b1@' || b.slug || '.demo-lead.invalid'
)
order by b.created_at desc;
