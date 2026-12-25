-- Edições manuais do cliente às alíneas de cada divisão, por option_id:
-- { "123": { "quantity": 10, "materialCost": 25.5 } } (materialCost por unidade, preço base)
ALTER TABLE client_budget_divisions
  ADD COLUMN IF NOT EXISTS overrides JSONB NOT NULL DEFAULT '{}'::jsonb;
