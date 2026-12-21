# Aviso de pedido novo no celular — plano

> Para quem executa: siga as tarefas em ordem, uma de cada vez, com commit ao fim de cada uma. Marque `- [ ]` ao concluir.

**Meta:** avisar dono e barbeiro, por push do navegador, a cada pedido do site ou do robô.
**Arquitetura:** tabela `push_subscriptions` + `web-push` no servidor (disparado no fim de `book()`) + `public/sw.js` + componente na tela Mais.
**Stack:** Next.js 16.4.6, Supabase, Vitest, `web-push`.
**Spec:** `docs/superpowers/specs/2026-12-21-aviso-de-pedido-novo-design.md`

## Restrições globais
- Textos em português do Brasil. Aviso **sem telefone** do cliente.
- Falha de envio nunca derruba `book()`.
- Nada de e-mail pessoal no VAPID `subject`: usar `getSiteUrl()`.
- Migração no Supabase de produção e variáveis na Vercel só com autorização do Pedro.
- Commits sem Claude como coautor.

## Foco da revisão
- Encaixe feito no painel (`fromPanel`) não avisa.
- "Qualquer profissional": avisa dono e o barbeiro que ficou com o horário, sem duplicar quando o dono é o próprio barbeiro.
- Inscrição vencida (404/410) é apagada; outro erro só é registrado.
- `after()` fora de requisição (scripts) não quebra o agendamento.
- Dois aparelhos da mesma pessoa recebem os dois.

### Tarefa 1: regras puras (`src/lib/push.ts` + teste)
**Arquivos:** criar `src/lib/push.ts`, `src/lib/push.test.ts`.
**Produz:**
- `pickRecipients(staff: { id: string; role: string }[], barberId: string): string[]` — ids do dono(s) e do barbeiro, sem repetição.
- `buildBookingPush(input: { customerName: string; serviceName: string; whenLabel: string }): { title: string; body: string; url: string }` — `title` "Novo pedido de horário", `body` "Fulano · Corte · amanhã às 15:00", `url` "/admin".
- [ ] Escrever os testes: dono + barbeiro; dono que é o próprio barbeiro não duplica; outro barbeiro da casa não recebe; `body` não contém dígitos de telefone.
- [ ] Rodar `npx vitest run src/lib/push.test.ts` e ver falhar.
- [ ] Implementar as duas funções puras.
- [ ] Rodar de novo e ver passar. Commit.

### Tarefa 2: banco
**Arquivos:** modificar `supabase/schema.sql` (final do arquivo), `src/lib/supabase/types.ts`.
- [ ] Acrescentar `push_subscriptions` com RLS (`user_id = auth.uid()` para select/insert/delete) e `grant select, insert, delete ... to authenticated`, tudo idempotente.
- [ ] Atualizar `types.ts` (arquivo em LF).
- [ ] `npx tsc --noEmit`. Commit. (Rodar no Supabase de produção só com autorização.)

### Tarefa 3: envio (`notifyNewBooking`)
**Arquivos:** modificar `src/lib/push.ts`, `src/lib/availability.ts`, `package.json`.
**Consome:** `pickRecipients`, `buildBookingPush`.
**Produz:** `notifyNewBooking(args: { barbershopId: string; barberId: string; customerName: string; serviceId: string; scheduledAt: string; timezone: string }): Promise<void>` — nunca lança.
- [ ] `npm i web-push` e `npm i -D @types/web-push`.
- [ ] Implementar: sem chaves VAPID, retorna sem fazer nada; lê staff e inscrições com `createAdminClient`; envia a cada inscrição; apaga as que respondem 404/410; captura todo o resto.
- [ ] Em `book()`, depois do insert com sucesso e se `!input.fromPanel`, chamar via `after()` com recuo (try/catch → chamada direta sem await).
- [ ] `npx tsc --noEmit` e `npx vitest run`. Commit.

### Tarefa 4: aparelho (service worker, ações, tela)
**Arquivos:** criar `public/sw.js`, `src/app/(admin)/admin/mais/push-actions.ts`, `src/app/(admin)/admin/mais/push-section.tsx`; modificar `mais/page.tsx`, `next.config.ts`.
- [ ] `public/sw.js`: evento `push` mostra a notificação (título, corpo, ícone `/icons/icon-192.png`); `notificationclick` foca/abre `/admin`.
- [ ] `next.config.ts`: cabeçalho `Cache-Control: no-cache, no-store, must-revalidate` em `/sw.js`.
- [ ] `subscribePush(sub)` e `unsubscribePush(endpoint)` com `requireStaff`, gravando só para o próprio usuário.
- [ ] Componente com estados: sem suporte, iPhone sem app instalado (instrução), pronto para ativar, ativado.
- [ ] Incluir o componente na página Mais. Testar no preview local (estados e erro de chave ausente). Commit.

### Tarefa 5: chaves, banco e teste ponta a ponta
- [ ] Gerar chaves VAPID (`npx web-push generate-vapid-keys`) e gravar em `.env.local`.
- [ ] Com autorização do Pedro: rodar a migração em produção e criar as variáveis na Vercel.
- [ ] Teste real: ativar no Chrome, fazer um agendamento no site e ver o aviso chegar; confirmar que um encaixe do painel não avisa.
- [ ] Registrar no vault e fechar.
