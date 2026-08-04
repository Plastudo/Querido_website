-- Tabela de leads (pedidos de versão profissional)
CREATE TABLE IF NOT EXISTS leads (
  id          UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  email       TEXT        NOT NULL,
  message     TEXT        NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- RLS: qualquer pessoa pode inserir, só admin pode ler
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "leads_insert_public"
  ON leads FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "leads_select_admin"
  ON leads FOR SELECT
  TO authenticated
  USING (auth.jwt() ->> 'email' = current_setting('app.admin_email', true));
