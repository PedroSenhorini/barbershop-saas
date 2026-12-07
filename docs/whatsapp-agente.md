# Agente de WhatsApp (Evolution API)

O agente atende os clientes da barbearia pelo WhatsApp: tira dúvidas, mostra horários livres,
agenda, remarca e cancela. Ele usa a mesma regra de agenda do site (`computeAvailability` e
`bookAppointment`, com a trava `appointments_no_overlap` do banco).

> **Conexão não oficial.** A Evolution API (modo Baileys) imita o WhatsApp Web. O WhatsApp pode
> bloquear o número. Use um número com histórico, não mande mensagem em massa e tenha um número
> reserva.

## Como funciona

```
Cliente ──WhatsApp──▶ Evolution API (Railway/VPS)
                         │  webhook POST /api/whatsapp/webhook  (header x-webhook-secret)
                         ▼
                      App na Vercel ── grava a mensagem, responde 200 na hora
                         │  depois da resposta (after()):
                         │  IA (AI SDK + AI Gateway) com ferramentas de agenda
                         ▼
                      Evolution API ◀── POST /message/sendText (com "digitando…")
```

- Uma instância da Evolution por barbearia. **O nome da instância é o id da barbearia.** O webhook
  descobre a barbearia sempre pelo nome da instância conferido em `whatsapp_connections`.
- A Evolution **não roda na Vercel** (precisa ficar ligada o tempo todo, com sessão em disco).
- Lembretes da véspera: Cron da Vercel uma vez por dia em `/api/cron/lembretes` (ver `vercel.json`).

## 1. Subir a Evolution API v2 na Railway

1. Crie um projeto na Railway e adicione:
   - **PostgreSQL** (plugin da Railway);
   - **Redis** (plugin da Railway);
   - um serviço **Docker Image** com a imagem oficial da Evolution API v2. Confira o nome e a tag
     atuais na documentação oficial (doc.evolution-api.com); use uma tag fixa (ex.: `v2.x.y`),
     nunca `latest`.
2. No serviço da Evolution, adicione um **volume** montado em `/evolution/instances` (é onde
   ficam as sessões do WhatsApp; sem ele, todo deploy desconecta os números).
3. Gere um domínio público para o serviço (Settings → Networking → Generate Domain).
4. Configure as variáveis do serviço da Evolution (nomes da v2; confira a lista completa no
   `.env.example` do repositório oficial da versão que você escolheu):

   | Variável | Valor |
   |---|---|
   | `SERVER_URL` | o domínio público gerado (https://…) |
   | `AUTHENTICATION_API_KEY` | uma chave longa e aleatória (vira o `EVOLUTION_API_KEY` do app) |
   | `DATABASE_ENABLED` | `true` |
   | `DATABASE_PROVIDER` | `postgresql` |
   | `DATABASE_CONNECTION_URI` | a URL do Postgres da Railway (`${{Postgres.DATABASE_URL}}`) |
   | `CACHE_REDIS_ENABLED` | `true` |
   | `CACHE_REDIS_URI` | a URL do Redis da Railway (`${{Redis.REDIS_URL}}`) |
   | `CACHE_REDIS_PREFIX_KEY` | `evolution` |
   | `CACHE_LOCAL_ENABLED` | `false` |
   | `WEBHOOK_GLOBAL_ENABLED` | `false` (o app configura o webhook por instância) |
   | `CONFIG_SESSION_PHONE_CLIENT` | `Barbearia` (nome que aparece em "Aparelhos conectados") |

5. Faça o deploy e confira que `https://SEU-DOMINIO/` responde com a mensagem de boas-vindas da
   Evolution.

Numa VPS, o equivalente é o `docker-compose` oficial da Evolution (Evolution + Postgres + Redis),
com o mesmo volume e as mesmas variáveis, atrás de HTTPS.

## 2. Variáveis na Vercel

Em Project Settings → Environment Variables (Production):

| Variável | O que é |
|---|---|
| `EVOLUTION_API_URL` | o domínio público da Evolution, sem barra no fim |
| `EVOLUTION_API_KEY` | o mesmo valor de `AUTHENTICATION_API_KEY` |
| `EVOLUTION_WEBHOOK_SECRET` | um segredo aleatório; o app o coloca no header `x-webhook-secret` de cada instância |
| `AI_GATEWAY_API_KEY` | chave do AI Gateway (Vercel → AI Gateway → API Keys). Na Vercel, sem a chave, o SDK tenta o token OIDC do projeto |
| `AI_MODEL` | modelo no formato `provedor/modelo` do AI Gateway (ex.: `anthropic/claude-sonnet-5.5`). Escolha um modelo com tool calling |
| `CRON_SECRET` | segredo aleatório; a Vercel manda `Authorization: Bearer <CRON_SECRET>` no cron |
| `NEXT_PUBLIC_SITE_URL` | recomendado: o domínio do app, usado no webhook e nos links `/h/<token>` |

Gere segredos com, por exemplo, `openssl rand -hex 32`.

### Quando os lembretes saem

`vercel.json` chama `/api/cron/lembretes` uma vez por dia, às 13h UTC (10h em Brasília), o que
cabe no plano Hobby. Cada execução lembra quem tem horário **amanhã** (no fuso da barbearia).

Limites de uma execução por dia:
- quem marcar depois do envio, para o dia seguinte, não recebe lembrete;
- com 8 s entre mensagens e o limite de tempo da função, saem cerca de 20 por barbearia por dia.

Se precisar de mais, chame a mesma rota de hora em hora por um agendador externo (ex.: Railway
Cron), com o header `Authorization: Bearer <CRON_SECRET>`. Ninguém recebe duas vezes.

## 3. Banco

Rode o `supabase/schema.sql` inteiro de novo no SQL Editor do Supabase (é idempotente). Ele cria
`whatsapp_connections`, `whatsapp_conversations`, `whatsapp_messages` e a coluna
`appointments.reminder_sent_at`, com RLS: a equipe lê o que é da própria barbearia e só altera o
modo da conversa; o resto é gravado pelo servidor.

## 4. Conectar o número

1. No painel, como dono: **Ajustes → WhatsApp automático → Conectar WhatsApp**.
   - O app cria a instância com o id da barbearia e já aponta o webhook para
     `https://SEU-APP/api/whatsapp/webhook` com o header `x-webhook-secret`.
2. No celular da barbearia: WhatsApp → **Aparelhos conectados → Conectar aparelho** e leia o QR.
   A tela confere a cada 3 s e mostra "Conectado" com o número.
3. Ligue **"Agente responde os clientes"**. Desligado, as mensagens só ficam em
   **Mais → Atendimento → Conversas**.

## 5. Testar

De **outro** celular, mande "oi" para o número conectado. Em alguns segundos o agente se apresenta.
Teste: "quais serviços vocês têm?", "tem horário amanhã à tarde?", agende, peça "meus
agendamentos", remarque e cancele. Mande um áudio: o agente avisa que só lê texto e a conversa
aparece com o selo **"Precisa de você"**.

Se nada acontecer:
- Logs da Vercel (`/api/whatsapp/webhook`): `401` = segredo do webhook diferente ou não enviado.
  Confira `EVOLUTION_WEBHOOK_SECRET` e se a versão da Evolution envia os `headers` do webhook
  (v2 recente). Clicar em "Conectar WhatsApp" de novo reaponta o webhook.
- `instância desconhecida`: a instância na Evolution não tem o nome igual ao id da barbearia.
- Logs da Evolution: erros de envio ou de sessão.

## Regras do agente (resumo)

- Responde só sobre a barbearia, em português, curto; nunca inventa preço, serviço ou horário.
- Na primeira resposta se apresenta como assistente automático e oferece falar com uma pessoa.
- Confirma serviço, dia, hora e nome antes de agendar. Agendamento entra como **solicitado** (a
  equipe confirma, como no site) com origem `whatsapp`.
- Cancelar/remarcar só agendamentos do telefone da conversa (tolerando o 9 do celular).
- Contato `@lid` (WhatsApp esconde o número): responde para o mesmo JID; para agendar, usa o número
  alternativo quando a Evolution manda, senão pede o WhatsApp com DDD.
- Mensagens em sequência viram uma resposta só; no máximo 1 resposta a cada 3 s e 30 por conversa
  por dia (depois disso, passa para a equipe).
- Falha ou demora da IA (25 s): manda "Já vou te responder, um instante 🙂" e passa para a equipe.
- Lembretes: solicitados/confirmados de amanhã, 1 por vez a cada 8 s por
  instância, nunca entre 21h e 8h no fuso da barbearia.
