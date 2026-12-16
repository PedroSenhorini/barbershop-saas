# Progresso — roadmap inspirado no NavalhaGO

Branch: `main` (nada commitado, a pedido). Última sessão: 16/12/2026.

## Antes de rodar
1. `npm install` (entraram `qrcode` e o AI SDK `ai@7.0.173`).
2. Rodar `supabase/schema.sql` inteiro no SQL Editor (idempotente; testado em Postgres local,
   3x seguidas, com o seed no meio).
3. Agente de WhatsApp (opcional): seguir `docs/whatsapp-agente.md` (Evolution na Railway, envs na
   Vercel, conectar o QR).

## Estado da verificação (30/11)
- `tsc --noEmit` OK · `npm run lint` OK · `npm test` 111 testes OK · `npm run build` OK.
- `schema.sql` rodado 3x seguidas + `seed.sql` em Postgres 16 local (Docker, com stubs do
  Supabase): OK. Conferido nas tabelas novas do WhatsApp: barbeiro lê só a própria barbearia, só
  altera `mode` da conversa, não grava mensagem nem liga o agente pela sessão; anon não vê nada;
  `external_id` repetido é recusado.
- Webhook em produção local (`next start`): sem segredo/segredo errado → 401; grupo ignorado; texto
  aceito com 200 em ~7 ms (processamento no `after()`). Cron sem `CRON_SECRET` → 401.
- **Ainda não testado ponta a ponta com a Evolution e a IA de verdade** (precisa da Evolution no
  ar, das envs e de um número conectado). Telas novas também não foram abertas no navegador.

## Pronto
- **Banco (schema.sql)**: clientes, bloqueios, horário fixo (series_id), lista de espera, vendas
  (register_sale), fiado (debt_payments), gaveta (cash_movements), cashback (trigger), avaliações,
  Clube (planos, assinaturas, pagamentos, register_club_payment), cadastros da porta (leads),
  origem do agendamento, comissão/meta da equipe, configurações de marketing, plano/teste/indicação.
- **Menu por área** (`lib/nav.ts`) + tela **Mais** (`/admin/mais`); barra do celular: Agenda,
  Clientes, Vender, Financeiro, Mais.
- Onda 1: `/admin/semana`, `/admin/bloqueios` (já respeitados na agenda online),
  `/admin/horarios-fixos`, `/admin/espera` + página pública `/:slug/espera`, `/admin/divulgar`
  (QR, links por canal) + pôster `/poster`.
- Onda 2: `/admin/vender` (balcão + comanda), `/admin/produtos` (preço de venda), `/admin/fiado`,
  `/admin/comissoes` (comissão e meta), Financeiro com troco/sangria/suprimento e vendas/fiado/Clube
  no caixa. Finalizar atendimento agora aceita "Fiado" e "Plano do Clube".
- Onda 3: etiquetas na ficha e filtro na lista, `/admin/chamar` (fila de sumidos), cashback
  (saldo e "usar" na ficha), avaliação no link do cliente `/h/:token` → `/admin/avaliacoes`,
  `/admin/fidelidade` (cashback, link do Google, pixel, Instagram, "sobre").
- Onda 4: `/admin/clube` (assinantes, vencidos, MRR, cobrança no WhatsApp, repasse por tempo) e
  `/admin/clube/planos`.
- Onda 5 (parcial): `?origem=` é gravado no agendamento (booking-flow + actions + availability);
  evento do pixel "Schedule" disparado ao agendar; página pública `/:slug/cadastro`.

## Feito em 23/11
- Lint: 3 erros de `Date.now()` no render (chamar, fiado) → helpers `daysSince`/`msDaysAgo` em `lib/time.ts`.
- Página pública `/:slug`: `?origem=` vai para o agendamento; pixel da Meta quando `meta_pixel_id`
  existe; "sobre", Instagram e atalhos para `/espera` e `/cadastro` (e link da espera quando o dia
  não tem horário).
- **Segurança**: `barbershops` sem leitura anônima (antes `using (true)` expunha telefone, plano,
  código de indicação e `active` de todas). Páginas públicas leem por `lib/public-barbershop.ts`
  (service role, só as colunas mostradas). **Rodar o schema.sql de novo no Supabase.**
- Telas novas: `/admin/cadastros`, `/admin/relatorios`, `/admin/desempenho`, `/admin/plano`,
  `/admin/novidades` (conteúdo em `lib/changelog.ts`). Contas puras em `lib/reports.ts` e
  `lib/plan.ts`, com testes.
- Indicação: `/cadastro?ref=CODIGO` mostra "Indicação de X" e grava `referred_by`. Aviso de teste
  no painel (só dono, últimos 7 dias). Nova env opcional `NEXT_PUBLIC_SUPPORT_WHATSAPP`.
- Limite de 1000 linhas do Supabase: `monthByBarber` (comissões/desempenho) e relatórios agora
  paginam com `fetchAll`.

## Feito em 30/11 — Agente de WhatsApp
- **Banco**: `whatsapp_connections`, `whatsapp_conversations` (com `remote_jid` para responder a
  contatos `@lid`), `whatsapp_messages` (`external_id` único por barbearia) e
  `appointments.reminder_sent_at`, com RLS e grant por coluna (`mode`). `source = 'whatsapp'` já
  passava na constraint e no `normalizeSource`.
- **Evolution** (`lib/evolution.ts`): criar instância com webhook + header secreto, QR, estado,
  logout, presença e envio com "digitando…" de 1,5–6 s; @lid respondido no mesmo JID.
- **Webhook** `/api/whatsapp/webhook`: segredo, 200 imediato + `after()`, barbearia pelo nome da
  instância no banco, idempotência, mídia → aviso único + equipe, rajadas viram 1 resposta,
  3 s entre respostas e 30 por dia por conversa.
- **Agente** (`lib/agent/`): prompt com dados reais, ferramentas (serviços, horários, agendar,
  meus agendamentos, cancelar, remarcar, informar telefone, chamar barbeiro) sobre
  `computeAvailability`/`bookAppointment`; falha da IA → "Já vou te responder…" + modo humano.
  Decisões: agendamento entra como **solicitado**; contato sem número → agente pede o WhatsApp.
- **Lembretes** `/api/cron/lembretes` + `vercel.json` (de hora em hora).
- **Painel**: Ajustes → WhatsApp automático (QR com atualização a cada 3 s, status, desconectar,
  ligar agente, aviso de conexão não oficial) e `/admin/conversas` (Mais → Atendimento).
- Regra "cliente pode cancelar" agora é uma só (`customerCanCancel`), usada pelo link `/h` e pelo
  agente. `bookAppointment` ganhou `replacingAppointmentId` (remarcar não conta no limite de 2).

## Feito em 07/12 — App Android/iOS
- `mobile/`: casca Capacitor que abre o site em `/admin` (ver `mobile/README.md`). Android testado
  no emulador: login, sessão, voltar, wa.me abre fora do app, tela sem conexão. iOS só gerado.
- Falta publicar o site (nenhum projeto na Vercel ainda) antes de gerar a versão das lojas.
- Corrigido: consultas com `.limit(5000/10000)` eram cortadas em 1000 linhas (fiado, clube,
  avaliações, entradas do financeiro); agora usam `fetchAll`.

## Feito em 07/12 — o que faltava no produto
- Esqueci minha senha, troca de senha do barbeiro pelo dono, Minha conta com exclusão,
  `/privacidade`, telas de erro e carregamento, lembretes 1x por dia (dia de amanhã).
- **Pendente do usuário:** rodar `schema.sql` de novo (função `delete_barbershop`); SMTP e Redirect
  URL no Supabase; preencher os dados da empresa em `/privacidade`.

## Feito em 16/12 — Nome, hospedagem gratuita e validação do WhatsApp
- **Nome do produto: Talco** (antes provisório). Aplicado em título, manifest, prévia do WhatsApp,
  landing e README. Ainda **sem consulta ao INPI** (classes 9, 35 e 42); só se checou domínio e
  concorrentes por busca. Descartados por conflito: Navalha (há sistemas com esse nome), Cadeira,
  Sua Vez.
- **Hospedagem 100% gratuita, por decisão:** Vercel Hobby (`talco.vercel.app`), Supabase grátis,
  cron 1x/dia, sem domínio próprio e sem servidor. O WhatsApp automático fica desligado; o `wa.me`
  é o padrão. Comprar domínio quando houver o primeiro cliente pagando.
- **Limpeza da Vercel:** ficaram só `portfolio`, `central-dados-corporativa`, `romantic-site` e
  `talco` (era `barbershop-saas-jwmw`). Foram apagados 41 projetos (sites de prospecção, testes e o
  app duplicado). A integração Supabase da Vercel, que apontava para outro projeto pausado, saiu
  junto; o app usa as variáveis manuais, que apontam para o banco `barbearia`.
- **Comando `npm run test:whatsapp`** (Evolution v2.3.8 em Docker + Supabase de teste, limpa tudo no
  fim). 76 verificações, todas ok. Ver `docs/whatsapp-agente.md`.
- **Segurança no banco:** o `schema.sql` revoga UPDATE de `anon` em `barbershops` e
  `whatsapp_conversations` (aplicado também no banco de produção). Políticas e grants conferidos
  contra o arquivo: sem outras divergências.
- **Limite de pedidos por IP** nos formulários públicos (agendar, lista de espera, cadastro de
  cliente, cadastro de barbearia, esqueci a senha): `src/lib/rate-limit.ts` + função
  `rate_limit_hit` no `schema.sql` (guarda só hash do IP; falha aberta se o banco não responder).
  **Só passa a valer depois de rodar o trecho novo do `schema.sql` no Supabase.**
- **Riscos assumidos no plano grátis:** a Vercel Hobby é para uso não comercial pelos termos deles
  (conferir antes de cobrar); o Supabase grátis pausa após 1 semana sem uso e não tem backup
  automático (o cron diário mantém o banco ativo, mas só depois de criar o `CRON_SECRET`).

## Próximos passos
1. Rodar `schema.sql` no Supabase e testar no navegador com o seed (celular de verdade também):
   agenda, vender, financeiro, clube, relatórios, desempenho, cadastros, plano, página pública,
   Ajustes → WhatsApp e Conversas.
2. Subir a Evolution (docs/whatsapp-agente.md), configurar as envs, conectar um número de teste e
   conversar de outro celular: agendar, remarcar, cancelar, áudio, pedir pessoa. **Já validado em
   16/12** com a Evolution v2.3.8 local (contrato, webhook com `headers`, fluxo do agente com modelo
   simulado e cron; ver "Já validado" no guia). **Falta só o que depende de você:** ler o QR com um
   número real, a IA real (`AI_GATEWAY_API_KEY`) e uma mensagem de texto de verdade do WhatsApp.
3. ~~Decidir o cron no plano Hobby~~ **Decidido em 16/12: manter 1x/dia** (`0 13 * * *`, 10h em
   Brasília). Reavaliar só se houver reclamação; o plano B é um agendador externo de hora em hora
   chamando a mesma rota com o `CRON_SECRET` (ver `docs/whatsapp-agente.md`).
4. Atualizar a planilha (aba Roadmap).
5. ~~Criar o `CRON_SECRET` no projeto `talco` da Vercel~~ **Feito em 16/12.** Falta só conferir no log
   da Vercel (Logs → `/api/cron/lembretes`) que o cron das 10h respondeu 200.
6. Corrigir o nome da variável do webhook: a Vercel tem `WHATSAPP_WEBHOOK_SECRET`, o código lê
   `EVOLUTION_WEBHOOK_SECRET` (só importa ao ligar o WhatsApp automático).
7. Consultar o INPI para "Talco" (classes 9, 35 e 42; a busca do INPI exige cadastro, não dá para
   automatizar).
8. **Hospedagem antes de cobrar o primeiro cliente.** Os Termos da Vercel (seção 4, Hobby Plan) dizem:
   "You shall only use the Services under a Hobby plan for your personal or non-commercial use", e
   que a Vercel pode desativar projetos do plano Hobby com ou sem aviso. Cobrar de barbearias é uso
   comercial. Até o primeiro cliente pagante, o Hobby serve para demonstração e teste; ao cobrar,
   migrar para o Vercel Pro (pago) ou para outra hospedagem que permita uso comercial no plano
   grátis (a verificar os termos de cada uma e a compatibilidade com o Next 16).

Fora do escopo por decisão: gateway de pagamento (cobrança manual), multiunidade. O WhatsApp
automático saiu desta lista: agora existe como agente opcional (conexão não oficial); o `wa.me`
com 1 toque continua sendo o padrão para quem não conectar.
