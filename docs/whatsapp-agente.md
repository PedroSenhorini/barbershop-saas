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
| `GROQ_API_KEY` | chave grátis da Groq (console.groq.com, sem cartão). Se existir, o agente usa a Groq e ignora o `AI_MODEL` |
| `AI_GATEWAY_API_KEY` | chave do AI Gateway (Vercel → AI Gateway → API Keys). Na Vercel, sem a chave, o SDK tenta o token OIDC do projeto |
| `AI_MODEL` | modelo no formato `provedor/modelo` do AI Gateway (ex.: `anthropic/claude-sonnet-5.5`). Escolha um modelo com tool calling |
| `CRON_SECRET` | segredo aleatório; a Vercel manda `Authorization: Bearer <CRON_SECRET>` no cron |
| `NEXT_PUBLIC_SITE_URL` | recomendado: o domínio do app, usado no webhook e nos links `/h/<token>` |

**IA grátis (Groq).** Usa `qwen/qwen3.8-27b` e, se ele recusar, `openai/gpt-oss-120b`
(`src/lib/agent/model.ts`). `npm run test:ia` conversa com a IA de verdade, com
agenda de mentira (gasta uns 10 pedidos da cota). Limite grátis por modelo, conferido em 23/12/2026: 10 pedidos por minuto,
100 por dia, 8 mil tokens por minuto, somando **todas** as barbearias. Cada resposta gasta de 1 a 5
pedidos. Acabou a cota: o cliente recebe "Já vou te responder" e o dono é avisado. Serve para testar e
demonstrar; com clientes pagando, apague a variável e volte ao AI Gateway.

Gere segredos com, por exemplo, `openssl rand -hex 32`.

### Quando os lembretes saem

`vercel.json` chama `/api/cron/lembretes` uma vez por dia, às 13h UTC (10h em Brasília), o que
cabe no plano Hobby. Cada execução lembra quem tem horário **amanhã** (no fuso da barbearia).

Limites de uma execução por dia:
- quem marcar depois do envio, para o dia seguinte, não recebe lembrete;
- com 8 s entre mensagens e o limite de tempo da função, saem cerca de 20 por barbearia por dia.

**Decisão (16/12/2026): manter 1 execução por dia** no plano Hobby. Só vale mudar se aparecer
reclamação concreta (lembrete cedo demais, ou cliente que marcou depois das 10h e ficou sem aviso).
Nesse caso, o caminho é o agendador externo abaixo, sem custo e sem mexer no código; o plano Pro da
Vercel (cron de hora em hora) só se compensar por outros motivos.

Se precisar de mais, chame a mesma rota de hora em hora por um agendador externo (ex.: Railway
Cron), com o header `Authorization: Bearer <CRON_SECRET>`. Ninguém recebe duas vezes.

### Teto do aviso de pedido recebido

O "recebemos seu pedido" sai sozinho quando alguém marca pelo site, com o telefone que a pessoa
digitou. Para ninguém usar isso contra o número da barbearia, há um teto (`NOTICE_LIMITS` em
`src/lib/agent/limits.ts`): 3 por dia para o mesmo telefone, 20 por hora e 60 por dia por barbearia.

- O agendamento entra normalmente; só a mensagem automática não sai.
- Confirmar e recusar são toques da equipe: saem sempre e não gastam a cota.
- Quando o teto da barbearia estoura, o dono recebe um aviso no celular, uma vez por dia.
- Se o contador (`rate_limit_hit`) não responder, a mensagem não sai.
- O dia vira à meia-noite UTC (21h em Brasília). O telefone vai para o contador em hash.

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

## Quando o servidor cai

Morta, a Evolution não manda evento de queda, então o app confere sozinho
(`src/lib/agent/connection-health.ts`): quando um envio falha, no toque em Confirmar/Recusar, ao abrir o
painel e no cron de lembretes.

- **Caiu:** marca `desconectado` mantendo `connected_at`, avisa o dono no celular (com o nome do cliente que
  ficou sem mensagem) e o painel volta para o botão que abre o WhatsApp com o texto pronto.
- **Voltou:** religa sozinho no próximo aviso, mensagem recebida, abertura do painel ou cron. Quem desconectou
  de propósito (`connected_at` vazio) não é religado.
- **Mensagem com mais de 10 minutos** (presa durante a queda): fica em Conversas, sem resposta do agente.
- **404 tem dois sentidos:** "instance does not exist" = servidor novo ou vazio (ler o QR resolve);
  "Application not found" = serviço parado na Railway.

**Trocar de servidor:** suba outra Evolution (seção 1), troque `EVOLUTION_API_URL` e `EVOLUTION_API_KEY` na
Vercel, refaça o deploy e peça a cada barbearia para ler o QR em Ajustes. O app recria a conexão.

`npm run test:queda` (Docker aberto, portas 8080 a 8082 livres, ~1 min) derruba e religa uma Evolution de
verdade com um banco de mentira na memória. Não toca o Supabase.

## Repetir a validação: `npm run test:whatsapp`

Comando que refaz a validação abaixo sempre que o agente ou a versão da Evolution mudar. Ele:

1. confere os pré-requisitos (Docker rodando, portas 8080, 8081 e 3100 livres, chaves do Supabase);
2. faz o build do app e sobe uma Evolution v2.3.8 descartável em Docker (com Postgres e Redis), com
   segredos aleatórios gerados na hora (nada é impresso nem gravado no projeto);
3. roda as três camadas: **contrato** com a Evolution real, **fluxo do agente** (Supabase real, IA com
   roteiro, sem custo) e **app real por HTTP** (webhook, conexão e cron);
4. **sempre** apaga os dados de teste e derruba containers, volumes e processos, mesmo se algo falhar
   ou se você apertar Ctrl+C. No fim imprime um resumo e sai com código diferente de zero se algo falhou.

**Antes de rodar:** defina `E2E_SHOP_SLUG=slug-da-barbearia-de-teste` (no `.env.local` ou na frente do
comando). Use uma conta de TESTE, nunca a de um cliente: o teste grava conversas e agendamentos nela e
apaga no fim. Se a barbearia já tiver uma conexão de WhatsApp, o comando recusa e não mexe nela.

| Comando | O que faz |
|---|---|
| `npm run test:whatsapp` | Tudo (a primeira vez baixa ~1 GB de imagens e leva uns minutos). |
| `npm run test:whatsapp -- --skip-build` | Reaproveita o `.next` atual. |
| `npm run test:whatsapp -- --only=contract` | Só uma camada: `contract`, `pipeline` ou `http`. |
| `npm run test:whatsapp -- --cleanup` | Apaga restos de uma execução interrompida (queda de energia, janela fechada) e sai. |

Fica **fora** do `npm test` e do CI de propósito: exige Docker e escreve no Supabase da conta de teste.
Os scripts estão em `scripts/whatsapp-e2e/`.

## Já validado (16/12/2026, Evolution v2.3.8)

Rodado com a Evolution `evoapicloud/evolution-api:v2.3.8` em Docker local (com Postgres e Redis),
o app em produção local (`next start`) e o Supabase real, na conta de teste:

- **Contrato com a Evolution real:** criar instância com o webhook, ler o webhook de volta, gerar o
  QR em base64, consultar o estado, reapontar o webhook e apagar a instância funcionam como o
  código espera. A Evolution **envia o header `x-webhook-secret`** nas três chamadas que fez
  (`connection.update`, `qrcode.updated`), então o 401 só acontece se o segredo estiver diferente.
- **Evolution real → app:** o QR gerado pela Evolution disparou o webhook de verdade e o app mudou
  o status para "aguardando QR" no banco.
- **App (HTTP):** segredo errado ou ausente → 401; resposta em ~15 ms; sem chave de IA, manda "Já vou
  te responder" e passa para a equipe; mensagem repetida é ignorada; grupo e instância desconhecida
  são ignorados; eventos de conexão atualizam status e número; o cron envia o lembrete uma vez só.
- **Agente (modelo com roteiro, sem custo):** serviços reais, agendar (entra como solicitado, origem
  whatsapp), meus agendamentos, cancelar, remarcar bloqueado para outro telefone, horário no passado
  recusado, chamar equipe, rajada vira uma resposta, 3 s entre respostas, limite diário, falha da
  IA, áudio e contato `@lid` (responde no mesmo JID e pede o número).

**Ainda NÃO validado** (precisa de você): a leitura do QR com um número real, receber e enviar
mensagem de verdade, a IA real (`AI_GATEWAY_API_KEY` e `AI_MODEL`) e o formato real de uma
mensagem de texto vinda do WhatsApp (os payloads de mensagem dos testes seguem o formato da
documentação da Evolution; os de conexão e QR são reais).

**Comportamentos da Evolution v2.3.8 que o app já trata:** enviar para instância desconectada
devolve 500 na hora; enviar durante a reconexão (`connecting`) fica pendurado até o tempo limite
do app (15 s); `logout` devolve 400 se nunca conectou e 500 durante a reconexão.

## Regras do agente (resumo)

- Responde só sobre a barbearia, em português, curto; nunca inventa preço, serviço ou horário.
- Na primeira resposta se apresenta como assistente automático e oferece falar com uma pessoa.
- Quando oferece horários, manda uma vez o link da agenda (`?origem=whatsapp`). O link e a apresentação
  da primeira resposta são garantidos pelo código (`complete-reply.ts`), não pela IA.
- Vendedor, parceria, emprego ou pesquisa: passa para a equipe e não opina, negocia nem conta que
  sistemas a barbearia usa em nome do dono.
- Confirma serviço, dia, hora e nome antes de agendar. Agendamento entra como **solicitado** (a
  equipe confirma, como no site) com origem `whatsapp`.
- Cancelar/remarcar só agendamentos do telefone da conversa (tolerando o 9 do celular).
- Contato `@lid` (WhatsApp esconde o número): responde para o mesmo JID; para agendar, usa o número
  alternativo quando a Evolution manda, senão pede o WhatsApp com DDD.
- Sempre que passa a conversa para a equipe (pedido do cliente, áudio, limite do dia, falha da IA), o
  dono recebe um aviso no celular que abre a conversa. Um aviso por passagem; se ela já estava com a
  equipe, não repete.
- Mensagens em sequência viram uma resposta só; no máximo 1 resposta a cada 3 s e 30 por conversa
  por dia (depois disso, passa para a equipe).
- Falha ou demora da IA (25 s): manda "Já vou te responder, um instante 🙂" e passa para a equipe.
- Lembretes: solicitados/confirmados de amanhã, 1 por vez a cada 8 s por
  instância, nunca entre 21h e 8h no fuso da barbearia.
