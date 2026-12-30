-- Respostas dos empreiteiros aos pedidos de orçamento. Aplicar depois de quote_requests.
-- O empreiteiro responde pelo link, sem conta; tudo o que envia é validado aqui contra o pedido.

-- Uma linha por versão da resposta: corrigir cria uma nova e a anterior fica visível ao cliente.
-- A numeração continua quando o empreiteiro responde a uma versão nova do pedido.
CREATE TABLE public.quote_responses (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_id       UUID        NOT NULL REFERENCES public.client_budgets(id) ON DELETE CASCADE,
  user_id         UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id      UUID        NOT NULL REFERENCES public.quote_requests(id) ON DELETE CASCADE,
  -- Vazio quando foi o cliente a carregar o PDF preenchido
  link_id         UUID        REFERENCES public.quote_request_links(id) ON DELETE CASCADE,
  version         INTEGER     NOT NULL,
  content         JSONB       NOT NULL,
  attachment_path TEXT,
  attachment_name TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (link_id, version)
);

-- Lugares reservados para anexos: só se aceita um ficheiro num caminho dado a um link ativo.
CREATE TABLE public.quote_uploads (
  path       TEXT        PRIMARY KEY DEFAULT gen_random_uuid() || '.pdf',
  link_id    UUID        NOT NULL REFERENCES public.quote_request_links(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_quote_responses_budget  ON public.quote_responses (budget_id);
CREATE INDEX idx_quote_responses_user    ON public.quote_responses (user_id);
CREATE INDEX idx_quote_responses_request ON public.quote_responses (request_id);
CREATE INDEX idx_quote_uploads_link      ON public.quote_uploads (link_id);

ALTER TABLE public.quote_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quote_uploads   ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.quote_responses, public.quote_uploads FROM anon, authenticated;
GRANT SELECT, DELETE ON public.quote_responses TO authenticated;

CREATE POLICY "users_read_own_quote_responses"
  ON public.quote_responses FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "users_delete_own_quote_responses"
  ON public.quote_responses FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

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

-- ── Validação do que o empreiteiro escreve ───────────────────────────────────

CREATE FUNCTION public._quote_amount(p_value JSONB, p_max NUMERIC DEFAULT 99999999.99)
RETURNS NUMERIC LANGUAGE plpgsql IMMUTABLE SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_value IS NULL OR jsonb_typeof(p_value) = 'null' THEN RETURN NULL; END IF;
  IF jsonb_typeof(p_value) <> 'number' OR (p_value #>> '{}')::numeric NOT BETWEEN 0 AND p_max THEN
    RAISE EXCEPTION 'Valor inválido' USING ERRCODE = '22023';
  END IF;
  RETURN round((p_value #>> '{}')::numeric, 2);
END;
$$;

CREATE FUNCTION public._quote_text(p_value TEXT, p_max INTEGER)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp
AS $$ SELECT nullif(trim(left(trim(p_value), p_max)), ''); $$;

CREATE FUNCTION public._quote_list(p_value JSONB)
RETURNS SETOF JSONB LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp
AS $$ SELECT jsonb_array_elements(CASE WHEN jsonb_typeof(p_value) = 'array' THEN p_value ELSE '[]'::jsonb END); $$;

/* Devolve a resposta só com campos conhecidos e com as contas feitas aqui. O que fica de fora
   de `items` ou de `divisions` é o que o empreiteiro não inclui. */
CREATE FUNCTION public._quote_response_content(p_request JSONB, p_response JSONB)
RETURNS JSONB LANGUAGE plpgsql IMMUTABLE SET search_path = public, pg_temp
AS $$
DECLARE
  v_mode     TEXT  := p_response->>'mode';
  v_name     TEXT  := _quote_text(p_response->>'name', 80);
  v_vat_in   BOOLEAN;
  v_vat_rate NUMERIC := _quote_amount(p_response->'vatRate', 30);
  v_items    JSONB;
  v_extras   JSONB;
  v_parts    JSONB;
  v_total    NUMERIC;
  v_expected INTEGER;
  v_found    INTEGER;
BEGIN
  IF v_name IS NULL THEN
    RAISE EXCEPTION 'Falta o nome do empreiteiro' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(p_response->'vatIncluded') = 'boolean' THEN
    v_vat_in := (p_response->>'vatIncluded')::boolean;
  END IF;

  IF v_mode = 'lines' THEN
    SELECT count(*) INTO v_expected FROM _quote_list(p_response->'items');

    WITH requested AS (
      SELECT i.value->>'id' AS id, (i.value->>'quantity')::numeric AS quantity,
        row_number() OVER (ORDER BY d.ordinality, s.ordinality, i.ordinality) AS n
      FROM jsonb_array_elements(p_request->'divisions') WITH ORDINALITY d
      CROSS JOIN LATERAL jsonb_array_elements(d.value->'sections') WITH ORDINALITY s
      CROSS JOIN LATERAL jsonb_array_elements(s.value->'items') WITH ORDINALITY i
    ), answered AS (
      SELECT r.id, r.n,
        nullif(_quote_amount(a->'quantity', 999999), r.quantity) AS quantity,
        coalesce(_quote_amount(a->'quantity', 999999), r.quantity) AS used_quantity,
        _quote_amount(a->'unitPrice') AS unit_price,
        _quote_amount(a->'total') AS total,
        _quote_text(a->>'note', 300) AS note
      FROM _quote_list(p_response->'items') a
      JOIN requested r ON r.id = a->>'id'
    ), priced AS (
      SELECT *, _quote_amount(to_jsonb(coalesce(round(unit_price * used_quantity, 2), total))) AS amount
      FROM answered
    )
    SELECT count(DISTINCT id) FILTER (WHERE amount IS NOT NULL AND used_quantity > 0), sum(amount),
      jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', id, 'quantity', quantity, 'unitPrice', unit_price, 'total', amount, 'note', note
      )) ORDER BY n)
    INTO v_found, v_total, v_items
    FROM priced;

    IF v_found <> v_expected THEN
      RAISE EXCEPTION 'A resposta tem linhas inválidas' USING ERRCODE = '22023';
    END IF;

    SELECT count(*), sum(amount), jsonb_agg(jsonb_build_object('divisionId', division, 'name', name, 'total', amount) ORDER BY n)
    INTO v_found, v_total, v_extras
    FROM (
      SELECT d.value->>'id' AS division, _quote_text(x.value->>'name', 200) AS name,
        _quote_amount(x.value->'total') AS amount, x.ordinality AS n
      FROM _quote_list(p_response->'extras') WITH ORDINALITY x(value, ordinality)
      LEFT JOIN jsonb_array_elements(p_request->'divisions') d ON d.value->>'id' = x.value->>'divisionId'
      WHERE d.value IS NOT NULL OR x.value->>'divisionId' IS NULL
    ) e
    WHERE name IS NOT NULL AND amount IS NOT NULL;

    IF v_found > 50 OR v_found <> (SELECT count(*) FROM _quote_list(p_response->'extras')) THEN
      RAISE EXCEPTION 'A resposta tem trabalhos acrescentados inválidos' USING ERRCODE = '22023';
    END IF;

    v_total := coalesce(v_total, 0) + coalesce((SELECT sum((i->>'total')::numeric) FROM _quote_list(v_items) i), 0);
    IF v_items IS NULL THEN v_total := NULL; END IF;

  ELSIF v_mode = 'divisions' THEN
    SELECT count(DISTINCT id), sum(amount), jsonb_agg(jsonb_build_object('id', id, 'total', amount) ORDER BY n)
    INTO v_found, v_total, v_parts
    FROM (
      SELECT d.value->>'id' AS id, _quote_amount(a->'total') AS amount, d.ordinality AS n
      FROM _quote_list(p_response->'divisions') a
      JOIN jsonb_array_elements(p_request->'divisions') WITH ORDINALITY d ON d.value->>'id' = a->>'id'
    ) p
    WHERE amount > 0;

    IF v_found <> (SELECT count(*) FROM _quote_list(p_response->'divisions')) THEN
      RAISE EXCEPTION 'A resposta tem divisões inválidas' USING ERRCODE = '22023';
    END IF;

  ELSIF v_mode = 'total' THEN
    v_total := _quote_amount(p_response->'total');
  END IF;

  IF v_total IS NULL OR v_total <= 0 THEN
    RAISE EXCEPTION 'A resposta não tem preços' USING ERRCODE = '22023';
  END IF;

  RETURN jsonb_strip_nulls(jsonb_build_object(
    'mode',        v_mode,
    'name',        v_name,
    'contact',     _quote_text(p_response->>'contact', 120),
    'vatIncluded', v_vat_in,
    'vatRate',     v_vat_rate,
    'items',       v_items,
    'extras',      v_extras,
    'divisions',   v_parts,
    'total',       _quote_amount(to_jsonb(v_total), 9999999999.99),
    'duration',    _quote_text(p_response->>'duration', 120),
    'start',       _quote_text(p_response->>'start', 80),
    'validity',    _quote_text(p_response->>'validity', 80),
    'notes',       _quote_text(p_response->>'notes', 1000)
  ));
END;
$$;

-- ── Funções públicas: só com o token do link ─────────────────────────────────

CREATE FUNCTION public._quote_link_status(p_link public.quote_request_links)
RETURNS TEXT LANGUAGE sql STABLE SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN p_link.id IS NULL              THEN 'invalid'
    WHEN p_link.disabled_at IS NOT NULL THEN 'disabled'
    WHEN p_link.expires_at <= now()     THEN 'expired'
    ELSE 'active'
  END;
$$;

/* O pedido e, se já respondeu por este link, a última resposta dele. Num link de uma versão nova por
   responder, vai a proposta que o mesmo empreiteiro fez à anterior, para não começar do zero. */
CREATE OR REPLACE FUNCTION public.get_quote_request(p_token TEXT)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_link    quote_request_links;
  v_request quote_requests;
  v_status  TEXT;
BEGIN
  SELECT * INTO v_link FROM quote_request_links WHERE token = p_token;
  v_status := _quote_link_status(v_link);
  IF v_status <> 'active' THEN RETURN jsonb_build_object('status', v_status); END IF;

  SELECT * INTO v_request FROM quote_requests WHERE id = v_link.request_id;
  RETURN jsonb_build_object(
    'status',          'active',
    'expires_at',      v_link.expires_at,
    'version',         v_request.version,
    'created_at',      v_request.created_at,
    'content',         v_request.content,
    'response', (
      SELECT jsonb_build_object(
        'version', r.version, 'created_at', r.created_at, 'content', r.content,
        'attachment_path', r.attachment_path, 'attachment_name', r.attachment_name
      )
      FROM quote_responses r WHERE r.link_id = v_link.id ORDER BY r.version DESC LIMIT 1
    ),
    'previous', (
      SELECT jsonb_build_object('content', a.content, 'has_attachment', a.attachment_path IS NOT NULL, 'divisions', r.content->'divisions')
      FROM quote_responses a
      JOIN quote_request_links l ON l.id = a.link_id
      JOIN quote_requests r ON r.id = l.request_id
      WHERE l.thread_id = v_link.thread_id AND r.version < v_request.version
      ORDER BY r.version DESC, a.version DESC LIMIT 1
    ),
    'is_replaced', EXISTS (
      SELECT 1 FROM quote_request_links l JOIN quote_requests r ON r.id = l.request_id
      WHERE l.thread_id = v_link.thread_id AND r.version > v_request.version AND _quote_link_status(l) = 'active'
    )
  );
END;
$$;

/* Reserva lugar para um anexo. No máximo 6 ficheiros por link, e só um por usar de cada vez. */
CREATE FUNCTION public.start_quote_upload(p_token TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_link   quote_request_links;
  v_status TEXT;
  v_path   TEXT;
BEGIN
  SELECT * INTO v_link FROM quote_request_links WHERE token = p_token FOR UPDATE;
  v_status := _quote_link_status(v_link);
  IF v_status <> 'active' THEN RETURN jsonb_build_object('status', v_status); END IF;

  DELETE FROM quote_uploads u
  WHERE u.link_id = v_link.id
    AND NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'quote-files' AND o.name = u.path);
  IF (SELECT count(*) FROM quote_uploads WHERE link_id = v_link.id) >= 6 THEN
    RETURN jsonb_build_object('status', 'limit');
  END IF;

  INSERT INTO quote_uploads (link_id) VALUES (v_link.id) RETURNING path INTO v_path;
  RETURN jsonb_build_object('status', 'ready', 'path', v_path);
END;
$$;

CREATE FUNCTION public._quote_file_exists(p_path TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM storage.objects
    WHERE bucket_id = 'quote-files' AND name = p_path AND metadata->>'mimetype' = 'application/pdf'
  );
$$;

/* Repetir o mesmo envio devolve a versão que já existe; corrigir cria a seguinte, até 10. */
CREATE FUNCTION public.submit_quote_response(p_token TEXT, p_response JSONB, p_attachment JSONB DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_link    quote_request_links;
  v_request quote_requests;
  v_last    quote_responses;
  v_status  TEXT;
  v_content JSONB;
  v_path    TEXT := p_attachment->>'path';
BEGIN
  SELECT * INTO v_link FROM quote_request_links WHERE token = p_token FOR UPDATE;
  v_status := _quote_link_status(v_link);
  IF v_status <> 'active' THEN RETURN jsonb_build_object('status', v_status); END IF;

  IF p_response IS NULL OR octet_length(p_response::text) > 300000 THEN
    RAISE EXCEPTION 'A resposta não é válida' USING ERRCODE = '22023';
  END IF;
  IF v_path IS NOT NULL AND NOT (
    EXISTS (SELECT 1 FROM quote_uploads WHERE path = v_path AND link_id = v_link.id) AND _quote_file_exists(v_path)
  ) THEN
    RAISE EXCEPTION 'O anexo não é válido' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_request FROM quote_requests WHERE id = v_link.request_id;
  v_content := _quote_response_content(v_request.content, p_response);
  IF NOT v_content ? 'vatIncluded' THEN
    RAISE EXCEPTION 'Falta o IVA' USING ERRCODE = '22023';
  END IF;
  IF NOT v_content ? 'vatRate' THEN
    RAISE EXCEPTION 'Falta a taxa de IVA' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_last FROM quote_responses WHERE link_id = v_link.id ORDER BY version DESC LIMIT 1;
  IF v_last.content = v_content AND v_last.attachment_path IS NOT DISTINCT FROM v_path THEN
    RETURN jsonb_build_object('status', 'sent');
  END IF;
  IF (SELECT count(*) FROM quote_responses WHERE link_id = v_link.id) >= 10 THEN
    RETURN jsonb_build_object('status', 'limit');
  END IF;

  INSERT INTO quote_responses (budget_id, user_id, request_id, link_id, version, content, attachment_path, attachment_name)
  VALUES (v_request.budget_id, v_request.user_id, v_request.id, v_link.id, (
      SELECT coalesce(max(a.version), 0) + 1 FROM quote_responses a JOIN quote_request_links l ON l.id = a.link_id
      WHERE l.thread_id = v_link.thread_id
    ), v_content,
    v_path, CASE WHEN v_path IS NOT NULL THEN coalesce(_quote_text(p_attachment->>'name', 120), 'orcamento.pdf') END);
  RETURN jsonb_build_object('status', 'sent');
END;
$$;

-- ── Funções do cliente ───────────────────────────────────────────────────────

/* Guarda a resposta de um empreiteiro que devolveu o PDF do pedido preenchido. */
CREATE FUNCTION public.import_quote_response(p_request_id UUID, p_response JSONB, p_attachment JSONB DEFAULT NULL)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_request quote_requests;
  v_path    TEXT := p_attachment->>'path';
  v_id      UUID;
BEGIN
  SELECT * INTO v_request FROM quote_requests WHERE id = p_request_id AND user_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido não encontrado' USING ERRCODE = 'P0002';
  END IF;
  IF p_response IS NULL OR octet_length(p_response::text) > 300000 THEN
    RAISE EXCEPTION 'A resposta não é válida' USING ERRCODE = '22023';
  END IF;
  IF v_path IS NOT NULL AND NOT (starts_with(v_path, auth.uid() || '/') AND _quote_file_exists(v_path)) THEN
    RAISE EXCEPTION 'O anexo não é válido' USING ERRCODE = '22023';
  END IF;

  INSERT INTO quote_responses (budget_id, user_id, request_id, version, content, attachment_path, attachment_name)
  VALUES (v_request.budget_id, v_request.user_id, v_request.id, 1, _quote_response_content(v_request.content, p_response),
    v_path, CASE WHEN v_path IS NOT NULL THEN coalesce(_quote_text(p_attachment->>'name', 120), 'orcamento.pdf') END)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

/* O IVA que faltava numa proposta lida de um PDF. */
CREATE FUNCTION public.set_quote_response_vat(p_response_id UUID, p_vat_included BOOLEAN, p_vat_rate NUMERIC)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_vat_rate NOT BETWEEN 0 AND 30 THEN
    RAISE EXCEPTION 'A taxa de IVA não é válida' USING ERRCODE = '22023';
  END IF;
  UPDATE quote_responses
  SET content = (content - 'vatIncluded' - 'vatRate')
    || jsonb_strip_nulls(jsonb_build_object('vatIncluded', p_vat_included, 'vatRate', round(p_vat_rate, 2)))
  WHERE id = p_response_id AND user_id = auth.uid() AND link_id IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Proposta não encontrada' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

-- ── Ficheiros: privados, só PDF, até 10 MB ───────────────────────────────────

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('quote-files', 'quote-files', false, 10485760, ARRAY['application/pdf']);

/* O empreiteiro só escreve no lugar reservado há menos de uma hora; o cliente, na sua pasta. */
CREATE FUNCTION public.can_upload_quote_file(p_path TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM quote_uploads u JOIN quote_request_links l ON l.id = u.link_id
    WHERE u.path = p_path AND u.created_at > now() - interval '1 hour' AND _quote_link_status(l) = 'active'
  ) OR (
    auth.uid() IS NOT NULL
    AND p_path ~ ('^' || auth.uid() || '/[0-9a-f-]{36}\.pdf$')
    AND (SELECT count(*) FROM storage.objects WHERE bucket_id = 'quote-files' AND starts_with(name, auth.uid() || '/')) < 200
  );
$$;

CREATE FUNCTION public.owns_quote_file(p_path TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    starts_with(p_path, auth.uid() || '/')
    OR EXISTS (SELECT 1 FROM quote_responses WHERE user_id = auth.uid() AND attachment_path = p_path)
  );
$$;

CREATE INDEX idx_quote_responses_attachment ON public.quote_responses (attachment_path) WHERE attachment_path IS NOT NULL;

CREATE POLICY "quote_files_insert" ON storage.objects FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'quote-files' AND public.can_upload_quote_file(name));

CREATE POLICY "quote_files_read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'quote-files' AND public.owns_quote_file(name));

CREATE POLICY "quote_files_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'quote-files' AND public.owns_quote_file(name));

REVOKE EXECUTE ON FUNCTION
  public._quote_amount(JSONB, NUMERIC), public._quote_text(TEXT, INTEGER), public._quote_list(JSONB),
  public._quote_response_content(JSONB, JSONB), public._quote_link_status(public.quote_request_links),
  public._quote_file_exists(TEXT), public.start_quote_upload(TEXT),
  public.submit_quote_response(TEXT, JSONB, JSONB), public.import_quote_response(UUID, JSONB, JSONB),
  public.set_quote_response_vat(UUID, BOOLEAN, NUMERIC),
  public.can_upload_quote_file(TEXT), public.owns_quote_file(TEXT)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.start_quote_upload(TEXT), public.submit_quote_response(TEXT, JSONB, JSONB),
  public.can_upload_quote_file(TEXT)
TO anon, authenticated;

GRANT EXECUTE ON FUNCTION public.import_quote_response(UUID, JSONB, JSONB), public.set_quote_response_vat(UUID, BOOLEAN, NUMERIC), public.owns_quote_file(TEXT) TO authenticated;
