-- Add optional target budget (defined by the client) to client_budgets
ALTER TABLE client_budgets ADD COLUMN IF NOT EXISTS target_budget NUMERIC DEFAULT NULL;
