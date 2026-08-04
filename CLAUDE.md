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
    Questionnaire.tsx, SupabaseQuestionnaire.tsx
  components/
    Admin/, auth/, Budget/, Questionnaire/
  services/
    adminService.ts       # CRUD de perguntas/divisões no Supabase
    questionnaireService.ts
  hooks/
    useDivisions.ts       # divisões da tabela Supabase
    useQuestionnaire.ts
  data/questionnaires/    # JSONs locais (kitchen.json, bathroom.json) — legado
  config/divisionIcons.tsx
```

## Base de dados (Supabase)

Tabelas principais: `divisions`, `questions`, `options`, `costs`, `question_rules`, `budget_items`.

As perguntas usam índices hierárquicos tipo `2.1`, `2.1.1`. O prefixo identifica a divisão (ex: `2` = cozinha).

Tipos de pergunta: `choice`, `multi_choice`, `boolean`, `numeric`, `text`.

## Admin Editor

Rota `/admin/editor/:prefix` — cria e edita perguntas por divisão. Cada opção pode ter custos (material, mão-de-obra, overhead), fórmula de quantidade, e descrição no orçamento.

## O que está feito

- Cozinha e Casa de Banho têm questionários completos (JSONs locais + Supabase)
- Sistema de auth (login/registo/forgot password)
- Orçamento em tempo real durante o questionário
- Exportação PDF
- Painel de admin para gerir divisões e perguntas

## Divisões previstas

Sala, Quarto, Escritório, Corredor, Garagem (por implementar no Admin Editor)

## Convenções

- Sem comentários desnecessários no código
- Variáveis de ambiente: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- Não alterar os JSONs em `src/data/questionnaires/` sem avisar
