-- Publicar os rascunhos, com cópia da versão anterior e possibilidade de a repor.

-- Versões que já estiveram no site
CREATE TABLE public.content_versions (
  id          BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  replaced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  replaced_by TEXT,
  reason      TEXT NOT NULL CHECK (reason IN ('publish', 'restore')),
  content     JSONB NOT NULL
);
ALTER TABLE public.content_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin_select_content_versions" ON public.content_versions FOR SELECT USING (is_admin());
REVOKE ALL ON public.content_versions FROM anon, authenticated;
GRANT SELECT ON public.content_versions TO authenticated;

-- Apagar uma opção deixa de apagar os valores já inseridos nas propostas de empreiteiros
ALTER TABLE public.contractor_budget_items ALTER COLUMN option_id DROP NOT NULL;
ALTER TABLE public.contractor_budget_items DROP CONSTRAINT contractor_budget_items_option_id_fkey;
ALTER TABLE public.contractor_budget_items ADD CONSTRAINT contractor_budget_items_option_id_fkey
  FOREIGN KEY (option_id) REFERENCES public.options(id) ON DELETE SET NULL;

CREATE FUNCTION public.content_snapshot()
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'divisions',      (SELECT coalesce(jsonb_agg(to_jsonb(t) - 'created_at' ORDER BY id), '[]') FROM divisions t),
    'questions',      (SELECT coalesce(jsonb_agg(to_jsonb(t) - 'created_at' - 'updated_at' ORDER BY id), '[]') FROM questions t),
    'options',        (SELECT coalesce(jsonb_agg(to_jsonb(t) - 'created_at' - 'updated_at' ORDER BY id), '[]') FROM options t),
    'costs',          (SELECT coalesce(jsonb_agg(to_jsonb(t) - 'id' - 'created_at' - 'updated_at' ORDER BY id), '[]') FROM costs t),
    'question_rules', (SELECT coalesce(jsonb_agg(to_jsonb(t) - 'id' - 'created_at' - 'updated_at' ORDER BY id), '[]') FROM question_rules t),
    'budget_items',   (SELECT coalesce(jsonb_agg(to_jsonb(t) - 'id' - 'created_at' - 'updated_at' ORDER BY id), '[]') FROM budget_items t)
  );
$$;

-- Deixa o conteúdo do site igual a `s`, mantendo os ids.
CREATE FUNCTION public.apply_content(s JSONB)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_kept TEXT[];
BEGIN
  IF jsonb_array_length(s->'divisions') = 0 OR jsonb_array_length(s->'questions') = 0 THEN
    RAISE EXCEPTION 'O conteúdo está vazio. Nada foi alterado.';
  END IF;

  -- Divisões com orçamentos de clientes ficam ocultas em vez de serem apagadas
  WITH hidden AS (
    UPDATE divisions d SET is_active = false
    WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(s->'divisions') e WHERE (e->>'id')::bigint = d.id)
      AND (EXISTS (SELECT 1 FROM client_budget_divisions c WHERE c.division_id = d.id)
        OR EXISTS (SELECT 1 FROM contractor_budgets c WHERE c.division_id = d.id))
    RETURNING prefix
  )
  SELECT coalesce(array_agg(prefix) FILTER (WHERE prefix IS NOT NULL), '{}') INTO v_kept FROM hidden;

  DELETE FROM divisions d
  WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(s->'divisions') e WHERE (e->>'id')::bigint = d.id)
    AND NOT EXISTS (SELECT 1 FROM client_budget_divisions c WHERE c.division_id = d.id)
    AND NOT EXISTS (SELECT 1 FROM contractor_budgets c WHERE c.division_id = d.id);

  DELETE FROM questions q
  WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(s->'questions') e WHERE (e->>'id')::bigint = q.id)
    AND NOT split_part(q.index, '.', 1) = ANY (v_kept);

  DELETE FROM options o USING questions q
  WHERE q.id = o.question_id
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(s->'options') e WHERE (e->>'id')::bigint = o.id)
    AND NOT split_part(q.index, '.', 1) = ANY (v_kept);

  -- Liberta as chaves únicas que mudam, para permitir trocas (2.1 <-> 2.2)
  UPDATE divisions d SET prefix = NULL
  FROM jsonb_populate_recordset(NULL::divisions, s->'divisions') n
  WHERE n.id = d.id AND n.prefix IS DISTINCT FROM d.prefix;
  UPDATE questions q SET index = '__' || q.id
  FROM jsonb_populate_recordset(NULL::questions, s->'questions') n
  WHERE n.id = q.id AND n.index IS DISTINCT FROM q.index;
  UPDATE options o SET value = '__' || o.id
  FROM jsonb_populate_recordset(NULL::options, s->'options') n
  WHERE n.id = o.id AND n.value IS DISTINCT FROM o.value;

  INSERT INTO divisions AS d (id, prefix, label, subtitle, icon_type, bg_color, icon_color, is_active, order_index)
  OVERRIDING SYSTEM VALUE
  SELECT id, prefix, label, subtitle, icon_type, bg_color, icon_color, is_active, order_index
  FROM jsonb_populate_recordset(NULL::divisions, s->'divisions')
  ON CONFLICT (id) DO UPDATE SET
    prefix = excluded.prefix, label = excluded.label, subtitle = excluded.subtitle,
    icon_type = excluded.icon_type, bg_color = excluded.bg_color, icon_color = excluded.icon_color,
    is_active = excluded.is_active, order_index = excluded.order_index;

  INSERT INTO questions AS q (id, index, text, type, required, help_text, unit, tip, order_index, parent_index, next_question_index)
  OVERRIDING SYSTEM VALUE
  SELECT id, index, text, type, required, help_text, unit, tip, order_index, parent_index, next_question_index
  FROM jsonb_populate_recordset(NULL::questions, s->'questions')
  ON CONFLICT (id) DO UPDATE SET
    index = excluded.index, text = excluded.text, type = excluded.type, required = excluded.required,
    help_text = excluded.help_text, unit = excluded.unit, tip = excluded.tip, order_index = excluded.order_index,
    parent_index = excluded.parent_index, next_question_index = excluded.next_question_index, updated_at = now()
  WHERE (q.index, q.text, q.type, q.required, q.help_text, q.unit, q.tip, q.order_index, q.parent_index, q.next_question_index)
    IS DISTINCT FROM (excluded.index, excluded.text, excluded.type, excluded.required, excluded.help_text, excluded.unit,
                      excluded.tip, excluded.order_index, excluded.parent_index, excluded.next_question_index);

  INSERT INTO options AS o (id, question_id, value, label, next_question_index, is_final_answer, order_index, is_addon, addon_info)
  OVERRIDING SYSTEM VALUE
  SELECT id, question_id, value, label, next_question_index, is_final_answer, order_index, is_addon, addon_info
  FROM jsonb_populate_recordset(NULL::options, s->'options')
  ON CONFLICT (id) DO UPDATE SET
    question_id = excluded.question_id, value = excluded.value, label = excluded.label,
    next_question_index = excluded.next_question_index, is_final_answer = excluded.is_final_answer,
    order_index = excluded.order_index, is_addon = excluded.is_addon, addon_info = excluded.addon_info, updated_at = now()
  WHERE (o.question_id, o.value, o.label, o.next_question_index, o.is_final_answer, o.order_index, o.is_addon, o.addon_info)
    IS DISTINCT FROM (excluded.question_id, excluded.value, excluded.label, excluded.next_question_index,
                      excluded.is_final_answer, excluded.order_index, excluded.is_addon, excluded.addon_info);

  UPDATE options o SET parent_option_id = n.parent_option_id
  FROM jsonb_populate_recordset(NULL::options, s->'options') n
  WHERE n.id = o.id AND n.parent_option_id IS DISTINCT FROM o.parent_option_id;

  DELETE FROM costs          WHERE option_id IN (SELECT (e->>'id')::bigint FROM jsonb_array_elements(s->'options') e);
  DELETE FROM question_rules WHERE option_id IN (SELECT (e->>'id')::bigint FROM jsonb_array_elements(s->'options') e);
  DELETE FROM budget_items   WHERE option_id IN (SELECT (e->>'id')::bigint FROM jsonb_array_elements(s->'options') e);

  INSERT INTO costs (option_id, cost_type, value, description)
  SELECT option_id, cost_type, value, description FROM jsonb_populate_recordset(NULL::costs, s->'costs');
  INSERT INTO question_rules (option_id, rule_type, quantity_formula, description)
  SELECT option_id, rule_type, quantity_formula, description FROM jsonb_populate_recordset(NULL::question_rules, s->'question_rules');
  INSERT INTO budget_items (option_id, description, category, order_index)
  SELECT option_id, description, category, order_index FROM jsonb_populate_recordset(NULL::budget_items, s->'budget_items');
END;
$$;

-- Permite atribuir o id público a uma linha nova antes de ela existir no site
ALTER TABLE public.draft_divisions ALTER CONSTRAINT draft_divisions_live_id_fkey DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE public.draft_questions ALTER CONSTRAINT draft_questions_live_id_fkey DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE public.draft_options   ALTER CONSTRAINT draft_options_live_id_fkey   DEFERRABLE INITIALLY IMMEDIATE;

DROP FUNCTION public.publish_content();

CREATE FUNCTION public.publish_content()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_next JSONB;
BEGIN
  IF NOT coalesce(is_admin(), false) THEN
    RAISE EXCEPTION 'Só administradores podem publicar.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('querido_content'));
  LOCK TABLE draft_divisions, draft_questions, draft_options, draft_costs, draft_question_rules, draft_budget_items IN SHARE ROW EXCLUSIVE MODE;

  IF EXISTS (SELECT 1 FROM divisions l WHERE NOT EXISTS (SELECT 1 FROM draft_divisions d WHERE d.live_id = l.id))
    OR EXISTS (SELECT 1 FROM questions l WHERE NOT EXISTS (SELECT 1 FROM draft_questions d WHERE d.live_id = l.id))
    OR EXISTS (SELECT 1 FROM options l WHERE NOT EXISTS (SELECT 1 FROM draft_options d WHERE d.live_id = l.id)) THEN
    RAISE EXCEPTION 'O site tem conteúdo que não está nos rascunhos. Nada foi publicado.';
  END IF;

  SET CONSTRAINTS draft_divisions_live_id_fkey, draft_questions_live_id_fkey, draft_options_live_id_fkey DEFERRED;
  UPDATE draft_divisions SET live_id = nextval(pg_get_serial_sequence('public.divisions', 'id')) WHERE live_id IS NULL AND NOT deleted;
  UPDATE draft_questions SET live_id = nextval(pg_get_serial_sequence('public.questions', 'id')) WHERE live_id IS NULL AND NOT deleted;
  UPDATE draft_options   SET live_id = nextval(pg_get_serial_sequence('public.options', 'id'))   WHERE live_id IS NULL AND NOT deleted;

  WITH opt AS (
    SELECT o.*, q.live_id AS live_question_id
    FROM draft_options o JOIN draft_questions q ON q.id = o.question_id
    WHERE NOT o.deleted AND NOT q.deleted
  )
  SELECT jsonb_build_object(
    'divisions', (SELECT coalesce(jsonb_agg(to_jsonb(d) || jsonb_build_object('id', d.live_id) ORDER BY d.id), '[]') FROM draft_divisions d WHERE NOT d.deleted),
    'questions', (SELECT coalesce(jsonb_agg(to_jsonb(q) || jsonb_build_object('id', q.live_id) ORDER BY q.id), '[]') FROM draft_questions q WHERE NOT q.deleted),
    'options', (SELECT coalesce(jsonb_agg(to_jsonb(o) || jsonb_build_object('id', o.live_id, 'question_id', o.live_question_id, 'parent_option_id', p.live_id) ORDER BY o.id), '[]')
                FROM opt o LEFT JOIN opt p ON p.id = o.parent_option_id),
    'costs', (SELECT coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('option_id', o.live_id) ORDER BY c.id), '[]') FROM draft_costs c JOIN opt o ON o.id = c.option_id),
    'question_rules', (SELECT coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('option_id', o.live_id) ORDER BY c.id), '[]') FROM draft_question_rules c JOIN opt o ON o.id = c.option_id),
    'budget_items', (SELECT coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('option_id', o.live_id) ORDER BY c.id), '[]') FROM draft_budget_items c JOIN opt o ON o.id = c.option_id)
  ) INTO v_next;

  INSERT INTO content_versions (replaced_by, reason, content) VALUES (auth.jwt()->>'email', 'publish', content_snapshot());
  PERFORM apply_content(v_next);
  PERFORM sync_drafts_from_live();
END;
$$;

-- Repõe uma versão anterior no site e nos rascunhos. Também pode ser desfeito.
CREATE FUNCTION public.restore_content_version(version_id BIGINT)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_content JSONB;
BEGIN
  IF NOT coalesce(is_admin(), false) THEN
    RAISE EXCEPTION 'Só administradores podem repor versões.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('querido_content'));
  SELECT content INTO v_content FROM content_versions WHERE id = version_id;
  IF v_content IS NULL THEN
    RAISE EXCEPTION 'Essa versão não existe.';
  END IF;
  INSERT INTO content_versions (replaced_by, reason, content) VALUES (auth.jwt()->>'email', 'restore', content_snapshot());
  PERFORM apply_content(v_content);
  PERFORM sync_drafts_from_live();
END;
$$;

CREATE FUNCTION public.discard_drafts()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT coalesce(is_admin(), false) THEN
    RAISE EXCEPTION 'Só administradores podem descartar rascunhos.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('querido_content'));
  PERFORM sync_drafts_from_live();
END;
$$;

REVOKE EXECUTE ON FUNCTION public.content_snapshot(), public.apply_content(JSONB) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.publish_content(), public.restore_content_version(BIGINT), public.discard_drafts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_content(), public.restore_content_version(BIGINT), public.discard_drafts() TO authenticated;
