-- Passo 1 de 2, a aplicar antes de publicar o site novo. Compatível com o site atual.
-- As propostas passam a apontar para a divisão concreta da obra (client_budget_divisions)
-- e não só para o tipo de divisão (divisions).

-- Ordem das divisões na obra, para "Casa de banho 1" e "Casa de banho 2" não trocarem
ALTER TABLE public.client_budget_divisions ADD COLUMN position INTEGER NOT NULL DEFAULT 0;

UPDATE public.client_budget_divisions d SET position = o.n
FROM (
  SELECT id, row_number() OVER (PARTITION BY budget_id ORDER BY saved_at, id) - 1 AS n
  FROM public.client_budget_divisions
) o
WHERE o.id = d.id AND o.n <> 0;

ALTER TABLE public.client_budget_divisions
  ADD CONSTRAINT client_budget_divisions_identity_key UNIQUE (id, budget_id, division_id);

-- A chave composta garante que a proposta e a divisão são da mesma obra e do mesmo tipo
ALTER TABLE public.contractor_budgets
  ADD COLUMN client_budget_division_id UUID,
  ADD CONSTRAINT contractor_budgets_client_budget_division_fkey
    FOREIGN KEY (client_budget_division_id, budget_id, division_id)
    REFERENCES public.client_budget_divisions (id, budget_id, division_id) ON DELETE CASCADE;

CREATE INDEX idx_contractor_budgets_client_division
  ON public.contractor_budgets (client_budget_division_id);

UPDATE public.contractor_budgets c SET client_budget_division_id = d.id
FROM public.client_budget_divisions d
WHERE d.budget_id = c.budget_id AND d.division_id = c.division_id;

-- O site atual ainda não envia a divisão concreta; o passo 2 retira este preenchimento
CREATE FUNCTION public._fill_contractor_budget_division()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
  SELECT id INTO NEW.client_budget_division_id
  FROM client_budget_divisions
  WHERE budget_id = NEW.budget_id AND division_id = NEW.division_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_fill_contractor_budget_division
  BEFORE INSERT ON public.contractor_budgets
  FOR EACH ROW WHEN (NEW.client_budget_division_id IS NULL)
  EXECUTE FUNCTION public._fill_contractor_budget_division();
