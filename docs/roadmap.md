# Roteiro de conclusão do Talco

Cada etapa é um pedaço do sistema com uma **conclusão** definida. Cada item
vale o mesmo dentro da etapa; a etapa só está concluída quando todos os itens
estão marcados. Rode `npm run progresso` para ver o percentual.

Regra para marcar `[x]`: o item está **no ar em produção e conferido**. Código
pronto mas nunca visto com dado real fica `[ ]` (por isso itens de "ver com
dado real" aparecem em aberto). A cada atualização: marcar o que fechou, rodar
`npm run progresso` e registrar o percentual no vault.

Atualizado em 21/12/2026.

## Etapa 1. Agenda e atendimento

**Conclusão:** o cliente agenda sozinho pelo celular e o barbeiro atende sem
sair do WhatsApp, em aparelhos reais.

- [x] Página pública de agendamento por link (com o nome da barbearia)
- [x] Painel no celular: agenda em lista e quadro, e semana
- [x] Serviços, equipe, horários e bloqueios
- [x] Horários fixos e lista de espera
- [x] Cliente confirma, avisa que está a caminho ou cancela pelo link pessoal
- [x] Adicionar o horário à agenda do celular (.ics)
- [x] Instalar como app (site instalável)
- [x] Aviso de pedido novo no celular do barbeiro (push)
- [ ] Aviso push testado em iPhone e Android reais
- [ ] Agendar, confirmar e baixar o .ics testados em celular real

## Etapa 2. Anti-falta e comunicação

**Conclusão:** a barbearia consegue lembrar todo cliente, com ou sem WhatsApp
conectado, e prova com número quanto isso reduz faltas.

- [x] Confirmação pelo WhatsApp (link com mensagem pronta)
- [x] Lembrete da véspera automático (barbearia com WhatsApp conectado)
- [x] Lembrete do dia automático
- [x] Fila manual "Lembrar clientes" (hoje e amanhã)
- [x] Sinal por Pix para quem já faltou
- [x] Painel de faltas (mês, tendência e lembrados contra sem lembrete)
- [ ] Lembrete automático visto saindo de verdade (log do cron e mensagem recebida)
- [ ] Número real conectado e chave de IA criada para o agente de WhatsApp
- [ ] Comparação com/sem lembrete vista com dado real (10+ atendimentos por lado)

## Etapa 3. Retenção e receita

**Conclusão:** o dono vê quanto dinheiro está parado e tem ferramenta pronta
para trazer o cliente de volta e vender mais.

- [x] Ficha de clientes com histórico, observações e etiquetas
- [x] Chamar quem sumiu (fila de mensagens prontas)
- [x] Cartão "dinheiro parado" na tela inicial
- [x] Fidelidade e cashback
- [x] Clube de assinatura
- [x] Pacotes de serviços
- [x] Vender no balcão, produtos e fiado
- [x] Comissões, metas e desempenho da equipe
- [x] Relatórios (faturamento, serviços, origem, ocupação)
- [ ] Cartão "dinheiro parado" visto com dado real de uma barbearia

## Etapa 4. Divulgação e aquisição

**Conclusão:** a barbearia divulga o link sozinha em todos os canais e o Talco
aparece quando o barbeiro pesquisa.

- [x] Link, QR Code e pôster para imprimir
- [x] Links por canal (Instagram, WhatsApp, cartaz) com origem nos relatórios
- [x] Imagem do QR para status e stories
- [x] Página inicial com planos, preços e botão de WhatsApp
- [ ] Compartilhar a imagem e escanear o QR testados no celular
- [x] Guia dentro do Divulgar para pôr o link no Google e no Instagram
- [ ] Conteúdo de comparação para aparecer em buscas (concorrentes dominam o Google)
- [ ] Nome definitivo escolhido e consulta ao INPI feita

## Etapa 5. Cobrança e negócio

**Conclusão:** dá para cobrar o primeiro barbeiro sem risco de a hospedagem ser
desativada e sem trabalho manual desorganizado.

- [x] Teste de 14 dias e catálogo de planos no código
- [x] Painel de assinaturas (superadmin) com vencimento e suspensão
- [x] Indicação ("indique e ganhe")
- [ ] Hospedagem comercial (o plano Hobby da Vercel proíbe uso comercial)
- [ ] Acesso ao superadmin testado logado
- [ ] Oferta de piloto decidida (fundador, plano grátis pequeno ou só o teste)
- [ ] Primeiro pagamento por Pix registrado no painel

## Etapa 6. Segurança, qualidade e legal

**Conclusão:** o que o sistema guarda de clientes está protegido e documentado,
e nada depende de ninguém lembrar de conferir à mão.

- [x] Limite de pedidos por IP, captcha e permissões do banco revisadas
- [x] Testes automáticos e verificação por etapas (`npm run etapas`)
- [x] Esqueci minha senha, exclusão de conta e política de privacidade
- [ ] E-mail de envio configurado (SMTP)
- [ ] Dados do responsável preenchidos na página de privacidade
- [ ] Segredo do cron conferido pelo log de uma execução real
- [ ] Verificação de e-mail exigida no acesso de superadmin

## Etapa 7. Validação com barbeiro real

**Conclusão:** pelo menos 3 barbearias pagando, com depoimento de uma delas.

- [x] Páginas de demonstração no ar para 5 barbearias
- [x] Mensagens de prospecção enviadas (44 contatos e link da demo nos 5 leads)
- [ ] Primeiro barbeiro respondeu
- [ ] Primeira barbearia em teste de 14 dias
- [ ] Primeira barbearia pagando
- [ ] Três barbearias pagando
- [ ] Depoimento de um cliente real
