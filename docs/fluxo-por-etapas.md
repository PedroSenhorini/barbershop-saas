# Fluxo de verificação de cada atualização

Este documento é o passo a passo de **uma** alteração. O avanço do sistema
inteiro, em etapas e porcentagem, está em `docs/roadmap.md` (`npm run progresso`).

Use este roteiro em toda mudança no Talco. Cada etapa tem um comando para o
terminal (PowerShell, na pasta do projeto) e um prompt para colar no Claude.
Só passe para a etapa seguinte quando a anterior estiver verde. Se algo
falhar, pare e cole a saída no Claude (etapa 9).

## Etapa 1. Entender e pesquisar

Antes de pedir qualquer coisa nova, confirme que o recurso já não existe.

```powershell
git status --short
git log --oneline -5
```

Prompt:
> Antes de fazer "<ideia>", confira no código se já existe algo parecido
> (nav.ts, páginas em src/app/(admin)/admin, src/lib) e me diga o que existe,
> o que falta e o que você recomenda. Não escreva código ainda.

## Etapa 2. Plano pequeno e testes primeiro

Prompt:
> Proponha o menor plano para "<ideia>": arquivos que mudam, se precisa de
> migração no banco, e os testes que vão provar o comportamento. Espere meu
> "pode".

Regra: lógica pura vai em `src/lib/` com teste em Vitest, escrito antes.

## Etapa 3. Implementar

Prompt:
> Pode. Faça com TDD: teste falhando, implementação mínima, teste passando.
> Não commite ainda.

## Etapa 4. Verificação local (tudo precisa passar)

Um comando roda tudo, na ordem, e para na primeira falha:

```powershell
npm run etapas            # git, tsc, eslint, vitest e build
npm run etapas -- 4       # só os testes
npm run etapas -- 2 4     # do tsc até os testes (sem o build lento)
npm run etapas -- lista   # mostra as etapas
```

O build é obrigatório antes do push: tipos, lint e testes não pegam erro de
empacotamento do Next (já derrubou um deploy). No fim ele diz "pronto para
commit" ou "NÃO PRONTO".

Prompt (se algo falhar):
> Falhou na etapa <n>. Saída: <cole>. Ache a causa raiz antes de corrigir.

## Etapa 5. Commit (sem Claude como coautor)

```powershell
git add <arquivos>
git commit -m "tipo(escopo): o que mudou"
git log --oneline -1
```

## Etapa 6. Migração no banco (só se a mudança mexe em tabela)

Ordem que não quebra produção: **migração antes do push**. Produção e
local usam o mesmo banco.

Prompt:
> A mudança precisa de migração? Se sim, mostre o SQL exato (idempotente, sem
> drop) e espere minha autorização antes de rodar no Supabase de produção.

Conferência depois de rodar:

```sql
select column_name, data_type
from information_schema.columns
where table_name = '<tabela>' and column_name = '<coluna>';
```

## Etapa 7. Push e deploy

```powershell
git push
```

Prompt:
> Já fiz o push, confere o deploy.

O Claude confere o estado na Vercel até ficar READY; se falhar, lê o log de
build.

## Etapa 8. Verificar em produção

Prompt:
> Confere em produção (talco.vercel.app, barbearia "teste") se "<recurso>"
> aparece e funciona. Diga o que foi testado de verdade e o que ficou sem
> testar. Feche as abas que abrir.

Dados reais (agendamento de amanhã, cliente sumido) só aparecem com
barbearia real. Registre como "falta ver com dado real".

## Etapa 9. Registrar e decidir o próximo passo

Marque no `docs/roadmap.md` o que fechou (só o que está no ar e conferido) e
rode `npm run progresso` para ver o novo percentual.

Prompt:
> Registre no vault (Agenda-barbearias.md) o que foi feito, o que foi
> verificado e o que falta. Depois me diga o próximo passo com sua opinião.

## Quando algo dá errado

| Sintoma | Primeira ação |
|---|---|
| Build da Vercel falhou | `npm run build` local; colar o log no Claude |
| Página quebra após o push | conferir se a migração (etapa 6) já rodou |
| Cron não enviou | pedir ao Claude: "leia os logs do cron /api/cron/lembretes" |
| Teste local passa, produção não | comparar variáveis de ambiente (Vercel x .env.local) |

## Regras fixas

- Commits e PRs sem Claude como coautor.
- Migração em produção e variáveis na Vercel só com autorização explícita.
- Prospecção: WhatsApp individual, pouca quantidade, parar no primeiro bloqueio.
- Nunca ler as conversas pessoais do WhatsApp Web.
