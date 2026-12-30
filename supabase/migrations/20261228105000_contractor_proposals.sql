-- Propostas inseridas à mão: preço global, IVA, anexo e obra inteira (sem divisão).
ALTER TABLE public.contractor_budgets
  ALTER COLUMN client_budget_division_id DROP NOT NULL,
  ALTER COLUMN division_id               DROP NOT NULL,
  ADD COLUMN total_price     NUMERIC(12, 2) CHECK (total_price > 0),
  ADD COLUMN vat_included    BOOLEAN,
  ADD COLUMN vat_rate        NUMERIC(5, 2) CHECK (vat_rate BETWEEN 0 AND 30),
  ADD COLUMN attachment_path TEXT,
  ADD COLUMN attachment_name TEXT,
  ADD CONSTRAINT contractor_budgets_division_check CHECK (
    (client_budget_division_id IS NULL) = (division_id IS NULL)
  );

-- Uma proposta para a obra tem alíneas de várias divisões; vazio nas antigas, que são só de uma.
ALTER TABLE public.contractor_budget_items
  ADD COLUMN client_budget_division_id UUID REFERENCES public.client_budget_divisions (id) ON DELETE CASCADE,
  DROP CONSTRAINT contractor_budget_items_contractor_budget_id_option_id_key,
  ADD CONSTRAINT contractor_budget_items_line_key
    UNIQUE NULLS NOT DISTINCT (contractor_budget_id, client_budget_division_id, option_id);

CREATE INDEX idx_contractor_budget_items_division ON public.contractor_budget_items (client_budget_division_id);

-- ── Anexos: privados, só PDF, até 10 MB, na pasta do cliente ─────────────────

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('quote-files', 'quote-files', false, 10485760, ARRAY['application/pdf']);

CREATE FUNCTION public.can_upload_quote_file(p_path TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL
    AND p_path ~ ('^' || auth.uid() || '/[0-9a-f-]{36}\.pdf$')
    AND (SELECT count(*) FROM storage.objects WHERE bucket_id = 'quote-files' AND starts_with(name, auth.uid() || '/')) < 200;
$$;

CREATE FUNCTION public.owns_quote_file(p_path TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$ SELECT auth.uid() IS NOT NULL AND starts_with(p_path, auth.uid() || '/'); $$;

CREATE POLICY "quote_files_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'quote-files' AND public.can_upload_quote_file(name));

CREATE POLICY "quote_files_read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'quote-files' AND public.owns_quote_file(name));

CREATE POLICY "quote_files_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'quote-files' AND public.owns_quote_file(name));

REVOKE EXECUTE ON FUNCTION public.can_upload_quote_file(TEXT), public.owns_quote_file(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_upload_quote_file(TEXT), public.owns_quote_file(TEXT) TO authenticated;
