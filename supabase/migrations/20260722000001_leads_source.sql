-- Distingue a origem do lead (ex: versao_profissional, acompanhamento_tecnico)
ALTER TABLE leads ADD COLUMN IF NOT EXISTS source TEXT;
