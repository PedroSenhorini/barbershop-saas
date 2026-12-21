# Aviso de pedido novo no celular (push) — design curto

## Intenção
O barbeiro usa só celular e WhatsApp. Se o pedido novo do site não avisa, ele não vê a tempo e volta a marcar tudo pelo WhatsApp. Um aviso no celular, mesmo com o app fechado, resolve isso sem custo por mensagem.

## Objetivos
- Botão "Ativar avisos" na tela **Mais** (todos da equipe, não só o dono) que liga o aviso neste aparelho.
- Todo pedido que **entra pelo site ou pelo robô de WhatsApp** dispara um aviso: "Novo pedido: Fulano, Corte, amanhã às 15:00". Tocar no aviso abre a agenda.
- Quem recebe: o dono e o barbeiro que ficou com o horário.
- Falha de envio nunca derruba nem atrasa o agendamento.

## Não objetivos
- Sem aviso de cancelamento do cliente, de lembrete ou de lista de espera (decisão minha, para o v1 ficar pequeno).
- Sem aviso para encaixe feito pelo próprio painel (quem lançou já sabe).
- Sem service worker de cache/offline; o worker só trata o aviso.
- Sem preferência por tipo de aviso nem horário de silêncio.

## Anti-objetivos
- O aviso nunca mostra telefone do cliente (a tela de bloqueio é visível a terceiros).
- Quem não ativou não recebe nada, e nada pede permissão sozinho: o navegador só pergunta depois do toque no botão.

## Abordagens consideradas
1. **Web Push com `web-push` e chaves VAPID (escolhida).** Padrão do navegador, grátis, funciona com o app fechado. No iPhone só com o app instalado na tela inicial e iOS 16.4+ (o guia do Next.js em `node_modules/next/dist/docs/01-app/02-guides/progressive-web-apps.md` diz o mesmo).
2. Aviso por WhatsApp (API/Evolution) para o próprio dono. Já temos a conexão, mas depende do número do dono estar conectado e pode ser lido como spam; fica como complemento futuro.
3. App nativo. Fora de cogitação para o estágio atual.

## Design
**Banco** (`supabase/schema.sql`, idempotente): tabela `push_subscriptions(id, user_id → users, barbershop_id → barbershops, endpoint unique, p256dh, auth, user_agent, created_at)`. RLS: a pessoa vê, cria e apaga só as próprias linhas. O envio usa service role (lê todas as inscrições da barbearia).

**Chaves:** `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` na Vercel e no `.env.local`. O `subject` do VAPID é a URL do site (`getSiteUrl`), nunca e-mail pessoal.

**Envio** (`src/lib/push.ts`): `pickRecipients` (função pura: dono + barbeiro do horário), `buildBookingPush` (função pura: título/corpo, sem telefone) e `notifyNewBooking` (consulta inscrições, envia com `web-push`, apaga as que respondem 404/410). Chamado ao fim de `book()` em `src/lib/availability.ts` quando `!fromPanel`, dentro de `after()` do Next (com recuo para não quebrar fora de uma requisição), e envolto em try/catch.

**Cliente:** `public/sw.js` (trata `push` e `notificationclick`, abre `/admin`); componente "Avisos no celular" na página Mais com 3 estados: não suportado/instalar o app (iPhone), ativar, ativado (com "Desativar"). Server actions `subscribePush` e `unsubscribePush`, protegidas por `requireStaff`.

**Cabeçalhos:** `/sw.js` sem cache (`next.config.ts`).

## Limites conhecidos
- iPhone exige instalar o app na tela inicial; o componente explica o passo.
- Aviso é "melhor esforço": se o aparelho estiver sem internet, chega quando voltar.
- Uma pessoa com 2 aparelhos recebe nos dois.

## Para o plano
Testar `pickRecipients` e `buildBookingPush` com Vitest (sem telefone no texto, "qualquer profissional", encaixe do painel não avisa). Migração no Supabase de produção e variáveis na Vercel só com autorização do Pedro.
