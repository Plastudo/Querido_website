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

As perguntas usam índices hierárquicos tipo `2.1`, `2.1.1`. O prefixo identifica a divisão (ex: `2` = cozinha).

Tipos de pergunta: `choice`, `multi_choice`, `boolean`, `numeric`, `text`.

Propostas de empreiteiros: o cliente insere-as à mão, e `utils/proposals.ts` prepara-as para comparar, sempre com IVA, como a estimativa: sem a taxa, a proposta aparece à parte e não entra na comparação. Uma proposta pode ser de uma divisão ou da obra toda (`contractor_budget_items.client_budget_division_id`). Os PDFs anexos ficam no bucket privado `quote-files`, que só o dono da obra lê.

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
