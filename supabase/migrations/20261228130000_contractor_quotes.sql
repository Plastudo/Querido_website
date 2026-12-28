-- Propostas guardadas na conta do empreiteiro. Aplicar depois de quote_responses.
-- Tabela à parte de quote_request_links para o cliente não ver que conta guardou a proposta.
-- Guarda-se a conversa (thread_id), para incluir as versões do pedido que vierem depois.

CREATE TABLE public.contractor_quotes (
  thread_id  UUID        PRIMARY KEY,
  link_id    UUID        NOT NULL REFERENCES public.quote_request_links(id) ON DELETE CASCADE,
  user_id    UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_contractor_quotes_user ON public.contractor_quotes (user_id);
CREATE INDEX idx_contractor_quotes_link ON public.contractor_quotes (link_id);

-- Só se lê e escreve pelas funções abaixo.
ALTER TABLE public.contractor_quotes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contractor_quotes FROM anon, authenticated;

/* `owner`: a conta é a do cliente que fez o pedido, que também conhece o link. Um link desativado
   não pode ser guardado: daria acesso às versões seguintes a quem o cliente já o tirou. */
CREATE FUNCTION public.contractor_quote_status(p_token TEXT)
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT coalesce((
    SELECT CASE
      WHEN r.user_id = auth.uid() THEN 'owner'
      WHEN c.user_id = auth.uid() THEN 'saved'
      WHEN c.user_id IS NOT NULL  THEN 'taken'
      WHEN l.disabled_at IS NULL AND EXISTS (SELECT 1 FROM quote_responses a WHERE a.link_id = l.id) THEN 'available'
    END
    FROM quote_request_links l
    JOIN quote_requests r ON r.id = l.request_id
    LEFT JOIN contractor_quotes c ON c.thread_id = l.thread_id
    WHERE l.token = p_token
  ), 'invalid');
$$;

/* Fica com a primeira conta que a guardar. */
CREATE FUNCTION public.save_contractor_quote(p_token TEXT)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  IF contractor_quote_status(p_token) = 'available' THEN
    INSERT INTO contractor_quotes (thread_id, link_id, user_id)
    SELECT thread_id, id, auth.uid() FROM quote_request_links WHERE token = p_token
    ON CONFLICT (thread_id) DO NOTHING;
  END IF;
  RETURN contractor_quote_status(p_token);
END;
$$;

/* A última resposta de cada conversa guardada e o link mais recente que o cliente lhe enviou. O token só
   vai enquanto esse link está aberto, e o que o cliente escreveu sobre si e sobre a casa nunca vai: isso
   só se vê no link. */
CREATE FUNCTION public.list_contractor_quotes()
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id',              c.thread_id,
    'status',          _quote_link_status(cur.link),
    'token',           CASE WHEN _quote_link_status(cur.link) = 'active' THEN (cur.link).token END,
    'expires_at',      (cur.link).expires_at,
    'has_update',      cur.version > a.request_version AND _quote_link_status(cur.link) = 'active',
    'content',         jsonb_set(a.request_content, '{context}', '{}'),
    'response', jsonb_build_object(
      'version', a.version, 'created_at', a.created_at, 'content', a.content,
      'attachment_path', a.attachment_path, 'attachment_name', a.attachment_name
    )
  ) ORDER BY a.created_at DESC), '[]')
  FROM contractor_quotes c
  JOIN LATERAL (
    SELECT q.*, r.version AS request_version, r.content AS request_content
    FROM quote_responses q
    JOIN quote_request_links l ON l.id = q.link_id
    JOIN quote_requests r ON r.id = l.request_id
    WHERE l.thread_id = c.thread_id
    ORDER BY r.version DESC, q.version DESC LIMIT 1
  ) a ON true
  JOIN LATERAL (
    SELECT l AS link, r.version
    FROM quote_request_links l JOIN quote_requests r ON r.id = l.request_id
    WHERE l.thread_id = c.thread_id AND r.version >= a.request_version
    ORDER BY l.disabled_at IS NULL DESC, r.version DESC LIMIT 1
  ) cur ON true
  WHERE c.user_id = auth.uid();
$$;

REVOKE EXECUTE ON FUNCTION
  public.contractor_quote_status(TEXT), public.save_contractor_quote(TEXT), public.list_contractor_quotes()
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.contractor_quote_status(TEXT), public.save_contractor_quote(TEXT), public.list_contractor_quotes()
TO authenticated;
