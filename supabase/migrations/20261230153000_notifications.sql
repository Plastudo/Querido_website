-- Notificações no site. Aplicar depois de contractor_quotes.
-- Calculam-se a partir dos pedidos e das respostas: nunca repetem nem ficam por apagar. Só se grava o que já foi lido.

CREATE TABLE public.notification_reads (
  user_id UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  key     TEXT        NOT NULL,
  read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);

ALTER TABLE public.notification_reads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notification_reads FROM anon, authenticated;

CREATE FUNCTION public._notifications(p_user_id UUID)
RETURNS TABLE (key TEXT, kind TEXT, at TIMESTAMPTZ, data JSONB)
LANGUAGE sql STABLE SET search_path = public, pg_temp
AS $$
  -- ── Cliente ──
  WITH sent AS (
    SELECT l AS link, l.id, l.thread_id, l.contractor_name, l.opened_at, l.created_at, r.budget_id, r.version, r.content->>'title' AS title
    FROM quote_requests r JOIN quote_request_links l ON l.request_id = r.id
    WHERE r.user_id = p_user_id
  ), received AS (
    SELECT s.*, a.id AS response_id, a.created_at AS sent_at,
      jsonb_build_object('total', a.content->'total', 'vatIncluded', a.content->'vatIncluded', 'vatRate', a.content->'vatRate') AS price,
      row_number() OVER newest AS position,
      lead(jsonb_build_object('total', a.content->'total', 'vatIncluded', a.content->'vatIncluded', 'vatRate', a.content->'vatRate')) OVER newest AS previous
    FROM sent s JOIN quote_responses a ON a.link_id = s.id
    WINDOW newest AS (PARTITION BY s.thread_id ORDER BY s.version DESC, a.version DESC)
  ), unanswered AS (
    -- 7 dias depois do primeiro link ou PDF, se a obra continuar sem propostas
    SELECT r.budget_id,
      (array_agg(r.content->>'title' ORDER BY r.version DESC))[1] AS title,
      least(min(r.pdf_downloaded_at), min((SELECT min(s.created_at) FROM sent s WHERE s.budget_id = r.budget_id))) + interval '7 days' AS due,
      EXISTS (SELECT 1 FROM sent s WHERE s.budget_id = r.budget_id AND _quote_link_status(s.link) = 'active') AS has_link,
      bool_or(r.pdf_downloaded_at IS NOT NULL) AS has_pdf
    FROM quote_requests r
    WHERE r.user_id = p_user_id
      AND NOT EXISTS (SELECT 1 FROM quote_responses a WHERE a.budget_id = r.budget_id)
      AND NOT EXISTS (SELECT 1 FROM contractor_budgets b WHERE b.budget_id = r.budget_id)
    GROUP BY r.budget_id
  -- ── Empreiteiro: o link mais recente de cada conversa guardada na conta ──
  ), saved AS (
    SELECT DISTINCT ON (c.thread_id) l AS link, l.id, l.token, l.created_at, l.expires_at, l.disabled_at, r.content->>'title' AS title,
      EXISTS (SELECT 1 FROM quote_responses a WHERE a.link_id = l.id) AS is_answered
    FROM contractor_quotes c
    JOIN quote_request_links l ON l.thread_id = c.thread_id
    JOIN quote_requests r ON r.id = l.request_id
    WHERE c.user_id = p_user_id
    ORDER BY c.thread_id, r.version DESC
  ), everything AS (
    SELECT 'response:' || response_id AS key, 'response' AS kind, sent_at AS at, jsonb_build_object(
      'budget_id', budget_id, 'title', title, 'name', contractor_name, 'price', price, 'previous', previous) AS data
    FROM received WHERE position = 1
    UNION ALL
    SELECT 'opened:' || id, 'opened', opened_at, jsonb_build_object('budget_id', budget_id, 'title', title, 'name', contractor_name)
    FROM sent s WHERE opened_at IS NOT NULL AND _quote_link_status(link) = 'active'
      AND NOT EXISTS (SELECT 1 FROM quote_responses a WHERE a.link_id = s.id)
    UNION ALL
    SELECT 'reminder:' || budget_id, 'reminder', due, jsonb_build_object('budget_id', budget_id, 'title', title, 'via', CASE WHEN has_link THEN 'link' ELSE 'pdf' END)
    FROM unanswered WHERE has_link OR has_pdf
    UNION ALL
    SELECT 'version:' || id, 'version', created_at, jsonb_build_object('title', title, 'token', token)
    FROM saved WHERE _quote_link_status(link) = 'active' AND NOT is_answered
    UNION ALL
    SELECT 'closing:' || id, 'closing', expires_at - interval '5 days', jsonb_build_object('title', title, 'token', token, 'expires_at', expires_at)
    FROM saved WHERE _quote_link_status(link) = 'active'
    UNION ALL
    SELECT 'closed:' || id, 'closed', disabled_at, jsonb_build_object('title', title)
    FROM saved WHERE disabled_at IS NOT NULL
  )
  SELECT e.key, e.kind, e.at, e.data FROM everything e
  WHERE e.at BETWEEN now() - interval '60 days' AND now()
  ORDER BY e.at DESC LIMIT 30;
$$;

CREATE FUNCTION public.list_notifications()
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT coalesce(jsonb_agg(n.data || jsonb_build_object(
    'key', n.key, 'kind', n.kind, 'at', n.at,
    'is_read', EXISTS (SELECT 1 FROM notification_reads d WHERE d.user_id = auth.uid() AND d.key = n.key)
  ) ORDER BY n.at DESC), '[]')
  FROM _notifications(auth.uid()) n;
$$;

/* Só grava avisos que existem mesmo, e apaga os registos que já não servem. */
CREATE FUNCTION public.mark_notifications_read(p_keys TEXT[])
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  DELETE FROM notification_reads WHERE user_id = auth.uid() AND read_at < now() - interval '90 days';
  INSERT INTO notification_reads (user_id, key)
  SELECT auth.uid(), n.key FROM _notifications(auth.uid()) n WHERE n.key = ANY (p_keys)
  ON CONFLICT DO NOTHING;
$$;

REVOKE EXECUTE ON FUNCTION
  public._notifications(UUID), public.list_notifications(), public.mark_notifications_read(TEXT[])
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.list_notifications(), public.mark_notifications_read(TEXT[]) TO authenticated;
