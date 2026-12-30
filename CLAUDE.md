# Pato + Bravo — Querido.pt

Plataforma de orçamentação para obras de remodelação. O utilizador responde a um questionário por divisão e o sistema gera um orçamento detalhado.

## Stack

- React 19 + TypeScript + Vite
- Supabase (base de dados + auth)
- React Router v7
- i18next (PT/EN)
- jsPDF (exportação de orçamentos)

## Estrutura

```
src/
  pages/
    Admin/          # AdminDashboard.tsx, QuestionnaireEditor.tsx
    SupabaseQuestionnaire.tsx
  components/
    Admin/, auth/, Budget/, Questionnaire/
  services/
    adminService.ts       # CRUD de perguntas/divisões no Supabase
    questionnaireService.ts
  hooks/
    useDivisions.ts       # divisões da tabela Supabase
  config/divisionIcons.tsx
```

## Base de dados (Supabase)

Tabelas principais: `divisions`, `questions`, `options`, `costs`, `question_rules`, `budget_items`.

Obras dos clientes: `client_budgets`, `client_budget_divisions`, `contractor_budgets`, `contractor_budget_items`. Uma obra pode ter várias divisões do mesmo tipo: `client_budget_divisions.id` (`ProjectDivision.id`) identifica a divisão concreta e `workType` só o tipo. As alíneas só são únicas com a divisão (`itemKey`).

Pedidos a empreiteiros: `quote_requests` (cópia fixa da obra, uma linha por versão) e `quote_request_links` (um token por empreiteiro). O conteúdo é montado no servidor sem preços, a página pública é `/pedido/:token`, e só se escreve e lê em público pelas funções `*_quote_*`.

As perguntas usam índices hierárquicos tipo `2.1`, `2.1.1`. O prefixo identifica a divisão (ex: `2` = cozinha).

Tipos de pergunta: `choice`, `multi_choice`, `boolean`, `numeric`, `text`.

Respostas dos empreiteiros: `quote_responses` (uma linha por versão; sem `link_id` quando vem de um PDF carregado pelo cliente) e `quote_uploads`. O servidor valida e recalcula tudo em `_quote_response_content`. As propostas mostradas ao cliente juntam estas respostas e as `contractor_budgets` manuais em `utils/proposals.ts`, sempre com IVA, como a estimativa: sem a taxa, a proposta aparece à parte e não entra na comparação. Uma proposta manual pode ser de uma divisão ou da obra toda (`contractor_budget_items.client_budget_division_id`). Um trabalho acrescentado pelo empreiteiro fica na divisão indicada ou, sem divisão, nos custos gerais da obra. Os PDFs ficam no bucket privado `quote-files`, que só o dono da obra lê.

Contas de empreiteiros: `contractor_quotes` liga a conversa (`thread_id`) de um link respondido à conta de quem respondeu, só pelas funções `*_contractor_quote*`. A conta é igual às outras, com `user_metadata.contractor` só para a navegação. Página: `/propostas-enviadas`.

Versões do pedido: os links do mesmo empreiteiro em versões diferentes partilham o `thread_id` (`renew_quote_links`), e as respostas juntam-se numa só proposta.

Notificações: calculadas em `_notifications` a partir dos pedidos e das respostas; `notification_reads` só guarda o que já foi lido. No site, `useNotifications` e `NotificationBell`. Não há envio de emails.

## Admin Editor

Rota `/admin/editor/:prefix` — cria e edita perguntas por divisão. Cada opção pode ter custos (material, mão-de-obra, overhead), fórmula de quantidade, e descrição no orçamento.

## O que está feito

- Cozinha e Casa de Banho têm questionários completos (Supabase)
- Sistema de auth (login/registo/forgot password)
- Orçamento em tempo real durante o questionário
- Exportação PDF
- Painel de admin para gerir divisões e perguntas

## Divisões previstas

Sala, Quarto, Escritório, Corredor, Garagem (por implementar no Admin Editor)

## Convenções

- `:hover` só dentro de `@media (hover: hover)`, para os botões não ficarem marcados em ecrãs táteis
- Sem comentários desnecessários no código
- Textos do site: `t('Texto em português')` e a tradução em `src/i18n/en.json`. O admin fica só em português
- Textos da base de dados: `tc(texto)` ao mostrar e a tradução em `src/i18n/content.en.json`; sem tradução, aparece em português
- Variáveis de ambiente: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
