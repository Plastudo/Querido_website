-- As propostas deixam de guardar o PDF do empreiteiro. A aplicar depois de o site novo
-- estar publicado: o anterior ainda escreve nestas colunas.
-- A pasta `quote-files` fica vazia e sem acesso; o Supabase só deixa apagá-la no painel.

DROP POLICY "quote_files_insert" ON storage.objects;
DROP POLICY "quote_files_read"   ON storage.objects;
DROP POLICY "quote_files_delete" ON storage.objects;

DROP FUNCTION public.can_upload_quote_file(TEXT);
DROP FUNCTION public.owns_quote_file(TEXT);

ALTER TABLE public.contractor_budgets
  DROP COLUMN attachment_path,
  DROP COLUMN attachment_name;
