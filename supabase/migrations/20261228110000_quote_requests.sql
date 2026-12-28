-- Pedidos de orçamento a empreiteiros. O pedido é uma cópia fixa da obra guardada, feita aqui no
-- servidor e só com os campos que o empreiteiro pode ver: os preços nunca chegam a esta tabela.

CREATE TABLE public.quote_requests (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_id         UUID        NOT NULL REFERENCES public.client_budgets(id) ON DELETE CASCADE,
  user_id           UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  version           INTEGER     NOT NULL,
  content           JSONB       NOT NULL,
  pdf_downloaded_at TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (budget_id, version)
);

CREATE TABLE public.quote_request_links (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id      UUID        NOT NULL REFERENCES public.quote_requests(id) ON DELETE CASCADE,
  contractor_name TEXT        NOT NULL,
  -- O mesmo em todas as versões do pedido enviadas ao mesmo empreiteiro
  thread_id       UUID        NOT NULL DEFAULT gen_random_uuid(),
  token           TEXT        NOT NULL UNIQUE
                  DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at      TIMESTAMPTZ NOT NULL DEFAULT now() + interval '60 days',
  opened_at       TIMESTAMPTZ,
  disabled_at     TIMESTAMPTZ,
  UNIQUE (request_id, thread_id)
);

CREATE INDEX idx_quote_requests_user ON public.quote_requests (user_id);
CREATE INDEX idx_quote_request_links_request ON public.quote_request_links (request_id);
CREATE INDEX idx_quote_request_links_thread ON public.quote_request_links (thread_id);

-- O dono lê os seus pedidos; escrever só pelas funções abaixo. O público não acede às tabelas.
ALTER TABLE public.quote_requests      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quote_request_links ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.quote_requests, public.quote_request_links FROM anon, authenticated;
GRANT SELECT ON public.quote_requests, public.quote_request_links TO authenticated;

CREATE POLICY "users_read_own_quote_requests"
  ON public.quote_requests FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "users_read_own_quote_request_links"
  ON public.quote_request_links FOR SELECT TO authenticated
  USING (request_id IN (SELECT id FROM public.quote_requests WHERE user_id = (SELECT auth.uid())));

-- ── Conteúdo do pedido ───────────────────────────────────────────────────────

CREATE FUNCTION public._quote_request_divisions(p_budget_id UUID)
RETURNS JSONB LANGUAGE sql STABLE SET search_path = public, pg_temp
AS $$
  WITH rooms AS (
    SELECT id, position, snapshot, trim(snapshot->>'label') AS label,
      count(*)     OVER (PARTITION BY trim(snapshot->>'label')) AS repeated,
      row_number() OVER (PARTITION BY trim(snapshot->>'label') ORDER BY position, id) AS number
    FROM client_budget_divisions
    WHERE budget_id = p_budget_id AND snapshot IS NOT NULL
  ), content AS (
    SELECT r.*, (
      SELECT jsonb_agg(jsonb_build_object('title', trim(s.value->>'title'), 'items', i.items) ORDER BY s.ordinality)
      FROM jsonb_array_elements(r.snapshot->'budget'->'sections') WITH ORDINALITY s
      CROSS JOIN LATERAL (
        SELECT jsonb_agg(jsonb_build_object(
          'id',       r.id || ':' || (x.value->>'id'),
          'name',     trim(x.value->>'name'),
          'unit',     x.value->>'unit',
          'quantity', (x.value->>'quantity')::numeric
        ) ORDER BY x.ordinality) AS items
        FROM jsonb_array_elements(s.value->'items') WITH ORDINALITY x
        WHERE (x.value->>'quantity')::numeric > 0
      ) i
      WHERE i.items IS NOT NULL
    ) AS sections
    FROM rooms r
  )
  SELECT coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id',       id,
    'label',    label,
    'name',     snapshot->>'name',
    'number',   CASE WHEN repeated > 1 THEN number END,
    'sections', sections
  )) ORDER BY position, id), '[]'::jsonb)
  FROM content
  WHERE sections IS NOT NULL;
$$;

CREATE FUNCTION public._quote_request_context(p_context JSONB)
RETURNS JSONB LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp
AS $$
  SELECT coalesce(jsonb_object_agg(f.key, v.value) FILTER (WHERE v.value <> ''), '{}'::jsonb)
  FROM (VALUES
    ('zone', 120, NULL), ('date', 80, NULL), ('floor', 60, NULL), ('notes', 1000, NULL),
    ('name', 80, NULL), ('contact', 120, NULL), ('address', 200, NULL),
    ('elevator',  10, ARRAY['yes', 'no']),
    ('occupied',  10, ARRAY['yes', 'no']),
    ('materials', 10, ARRAY['client', 'contractor', 'discuss'])
  ) AS f(key, max_length, allowed)
  CROSS JOIN LATERAL (SELECT trim(left(trim(p_context->>f.key), f.max_length)) AS value) v
  WHERE f.allowed IS NULL OR v.value = ANY (f.allowed);
$$;

-- ── Funções do cliente ───────────────────────────────────────────────────────

/* O que o pedido levaria se fosse criado agora: serve para rever e para saber se a obra mudou. */
CREATE FUNCTION public.preview_quote_request(p_budget_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM client_budgets WHERE id = p_budget_id AND user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Obra não encontrada' USING ERRCODE = 'P0002';
  END IF;
  RETURN _quote_request_divisions(p_budget_id);
END;
$$;

/* Cria a versão seguinte do pedido; se nada mudou, devolve a última. */
CREATE FUNCTION public.create_quote_request(p_budget_id UUID, p_title TEXT, p_context JSONB)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_last    quote_requests;
  v_title   TEXT := trim(left(trim(coalesce(p_title, '')), 60));
  v_content JSONB;
  v_id      UUID;
BEGIN
  PERFORM 1 FROM client_budgets WHERE id = p_budget_id AND user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Obra não encontrada' USING ERRCODE = 'P0002';
  END IF;

  v_content := jsonb_build_object(
    'title',     v_title,
    'context',   _quote_request_context(coalesce(p_context, '{}'::jsonb)),
    'divisions', _quote_request_divisions(p_budget_id)
  );
  IF v_title = '' OR v_content->'divisions' = '[]'::jsonb THEN
    RAISE EXCEPTION 'O pedido não tem título ou trabalhos' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_last FROM quote_requests WHERE budget_id = p_budget_id ORDER BY version DESC LIMIT 1;
  IF v_last.content = v_content THEN
    RETURN v_last.id;
  END IF;

  INSERT INTO quote_requests (budget_id, user_id, version, content)
  VALUES (p_budget_id, auth.uid(), coalesce(v_last.version, 0) + 1, v_content)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE FUNCTION public.create_quote_link(p_request_id UUID, p_contractor_name TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_name TEXT := trim(left(trim(coalesce(p_contractor_name, '')), 80));
  v_id   UUID;
BEGIN
  PERFORM 1 FROM quote_requests WHERE id = p_request_id AND user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido não encontrado' USING ERRCODE = 'P0002';
  END IF;
  IF v_name = '' THEN
    RAISE EXCEPTION 'Falta o nome do empreiteiro' USING ERRCODE = '22023';
  END IF;
  IF (SELECT count(*) FROM quote_request_links WHERE request_id = p_request_id) >= 50 THEN
    RAISE EXCEPTION 'Demasiados links neste pedido' USING ERRCODE = '54000';
  END IF;

  INSERT INTO quote_request_links (request_id, contractor_name)
  VALUES (p_request_id, v_name)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

/* Links da versão nova para empreiteiros a quem já se pediu. Repetir não cria links a mais. */
CREATE FUNCTION public.renew_quote_links(p_request_id UUID, p_thread_ids UUID[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_request quote_requests;
BEGIN
  SELECT * INTO v_request FROM quote_requests WHERE id = p_request_id AND user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido não encontrado' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO quote_request_links (request_id, contractor_name, thread_id)
  SELECT p_request_id, last.contractor_name, last.thread_id
  FROM (
    SELECT DISTINCT ON (l.thread_id) l.thread_id, l.contractor_name, l.disabled_at
    FROM quote_request_links l JOIN quote_requests r ON r.id = l.request_id
    WHERE r.budget_id = v_request.budget_id AND r.version < v_request.version AND l.thread_id = ANY (p_thread_ids)
    ORDER BY l.thread_id, r.version DESC
  ) last
  WHERE last.disabled_at IS NULL
  ON CONFLICT (request_id, thread_id) DO NOTHING;

  IF (SELECT count(*) FROM quote_request_links WHERE request_id = p_request_id) > 50 THEN
    RAISE EXCEPTION 'Demasiados links neste pedido' USING ERRCODE = '54000';
  END IF;
END;
$$;

CREATE FUNCTION public.disable_quote_link(p_link_id UUID)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  UPDATE quote_request_links l SET disabled_at = now()
  FROM quote_requests r
  WHERE l.id = p_link_id AND l.disabled_at IS NULL AND r.id = l.request_id AND r.user_id = auth.uid();
$$;

CREATE FUNCTION public.mark_quote_pdf_downloaded(p_request_id UUID)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  UPDATE quote_requests SET pdf_downloaded_at = now()
  WHERE id = p_request_id AND user_id = auth.uid();
$$;

-- ── Funções públicas: só com o token do link ─────────────────────────────────

CREATE FUNCTION public.get_quote_request(p_token TEXT)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_link    quote_request_links;
  v_request quote_requests;
BEGIN
  SELECT * INTO v_link FROM quote_request_links WHERE token = p_token;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'invalid'); END IF;
  IF v_link.disabled_at IS NOT NULL THEN RETURN jsonb_build_object('status', 'disabled'); END IF;
  IF v_link.expires_at <= now() THEN RETURN jsonb_build_object('status', 'expired'); END IF;

  SELECT * INTO v_request FROM quote_requests WHERE id = v_link.request_id;
  RETURN jsonb_build_object(
    'status',          'active',
    'contractor_name', v_link.contractor_name,
    'expires_at',      v_link.expires_at,
    'version',         v_request.version,
    'created_at',      v_request.created_at,
    'content',         v_request.content
  );
END;
$$;

/* Chamada pela página depois de abrir: as pré-visualizações das mensagens não a executam. */
CREATE FUNCTION public.mark_quote_link_opened(p_token TEXT)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  UPDATE quote_request_links l SET opened_at = now()
  FROM quote_requests r
  WHERE l.token = p_token AND l.opened_at IS NULL AND l.disabled_at IS NULL AND l.expires_at > now()
    AND r.id = l.request_id AND r.user_id IS DISTINCT FROM auth.uid();
$$;

REVOKE EXECUTE ON FUNCTION
  public._quote_request_divisions(UUID), public._quote_request_context(JSONB),
  public.preview_quote_request(UUID), public.create_quote_request(UUID, TEXT, JSONB),
  public.create_quote_link(UUID, TEXT), public.renew_quote_links(UUID, UUID[]),
  public.disable_quote_link(UUID),
  public.mark_quote_pdf_downloaded(UUID),
  public.get_quote_request(TEXT), public.mark_quote_link_opened(TEXT)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.preview_quote_request(UUID), public.create_quote_request(UUID, TEXT, JSONB),
  public.create_quote_link(UUID, TEXT), public.renew_quote_links(UUID, UUID[]),
  public.disable_quote_link(UUID),
  public.mark_quote_pdf_downloaded(UUID)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.get_quote_request(TEXT), public.mark_quote_link_opened(TEXT)
TO anon, authenticated;
