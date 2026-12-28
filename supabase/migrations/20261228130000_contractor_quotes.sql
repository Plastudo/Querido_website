-- Propostas guardadas na conta do empreiteiro. Aplicar depois de quote_responses.
-- Tabela à parte de quote_request_links para o cliente não ver que conta guardou a proposta.

CREATE TABLE public.contractor_quotes (
  link_id    UUID        PRIMARY KEY REFERENCES public.quote_request_links(id) ON DELETE CASCADE,
  user_id    UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_contractor_quotes_user ON public.contractor_quotes (user_id);

-- Só se lê e escreve pelas funções abaixo.
ALTER TABLE public.contractor_quotes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contractor_quotes FROM anon, authenticated;

/* `owner`: a conta é a do cliente que fez o pedido, que também conhece o link. */
CREATE FUNCTION public.contractor_quote_status(p_token TEXT)
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT coalesce((
    SELECT CASE
      WHEN r.user_id = auth.uid() THEN 'owner'
      WHEN c.user_id = auth.uid() THEN 'saved'
      WHEN c.user_id IS NOT NULL  THEN 'taken'
      WHEN EXISTS (SELECT 1 FROM quote_responses a WHERE a.link_id = l.id) THEN 'available'
    END
    FROM quote_request_links l
    JOIN quote_requests r ON r.id = l.request_id
    LEFT JOIN contractor_quotes c ON c.link_id = l.id
    WHERE l.token = p_token
  ), 'invalid');
$$;

/* Fica com a primeira conta que a guardar. */
CREATE FUNCTION public.save_contractor_quote(p_token TEXT)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  IF contractor_quote_status(p_token) = 'available' THEN
    INSERT INTO contractor_quotes (link_id, user_id)
    SELECT id, auth.uid() FROM quote_request_links WHERE token = p_token
    ON CONFLICT (link_id) DO NOTHING;
  END IF;
  RETURN contractor_quote_status(p_token);
END;
$$;

/* A última versão de cada proposta guardada. O token só vai enquanto o pedido está aberto, e o que o
   cliente escreveu sobre si e sobre a casa nunca vai: isso só se vê no link. */
CREATE FUNCTION public.list_contractor_quotes()
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id',              l.id,
    'status',          _quote_link_status(l),
    'token',           CASE WHEN _quote_link_status(l) = 'active' THEN l.token END,
    'expires_at',      l.expires_at,
    'content',         jsonb_set(r.content, '{context}', '{}'),
    'response', jsonb_build_object(
      'version', a.version, 'created_at', a.created_at, 'content', a.content,
      'attachment_path', a.attachment_path, 'attachment_name', a.attachment_name
    )
  ) ORDER BY a.created_at DESC), '[]')
  FROM contractor_quotes c
  JOIN quote_request_links l ON l.id = c.link_id
  JOIN quote_requests r ON r.id = l.request_id
  JOIN LATERAL (SELECT * FROM quote_responses WHERE link_id = l.id ORDER BY version DESC LIMIT 1) a ON true
  WHERE c.user_id = auth.uid();
$$;

REVOKE EXECUTE ON FUNCTION
  public.contractor_quote_status(TEXT), public.save_contractor_quote(TEXT), public.list_contractor_quotes()
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.contractor_quote_status(TEXT), public.save_contractor_quote(TEXT), public.list_contractor_quotes()
TO authenticated;
