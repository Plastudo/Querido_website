-- Passo 2 de 2, a aplicar depois de o site novo estar publicado: o site anterior
-- precisa desta regra para guardar.

ALTER TABLE public.client_budget_divisions
  DROP CONSTRAINT client_budget_divisions_budget_id_division_id_key;

DROP TRIGGER trg_fill_contractor_budget_division ON public.contractor_budgets;
DROP FUNCTION public._fill_contractor_budget_division();

ALTER TABLE public.contractor_budgets ALTER COLUMN client_budget_division_id SET NOT NULL;
