-- Cada linha do orçamento passa a ter a unidade definida no admin.
ALTER TABLE public.budget_items       ADD COLUMN unit TEXT CHECK (unit IN ('m2', 'ml', 'm3', 'un', 'hr', 'vb'));
ALTER TABLE public.draft_budget_items ADD COLUMN unit TEXT CHECK (unit IN ('m2', 'ml', 'm3', 'un', 'hr', 'vb'));

-- Valores iniciais, que o admin pode mudar
UPDATE public.budget_items b SET unit = CASE
  WHEN r.quantity_formula ~ '^sqrt\(Q[0-9.]+\)(\*[0-9])?$' THEN 'ml'
  WHEN r.quantity_formula LIKE '%Q%' THEN 'm2'
  WHEN q.index IN ('1.4', '1.6.1', '1.6.3', '2.7', '2.8', '6.9', '8.1', '9.9') THEN 'vb'
  WHEN q.index = '3.7' AND b.description = 'Instalação elétrica nova' THEN 'vb'
  ELSE 'un'
END
FROM public.options o
JOIN public.questions q ON q.id = o.question_id
LEFT JOIN public.question_rules r ON r.option_id = o.id
WHERE o.id = b.option_id;

UPDATE public.draft_budget_items d SET unit = b.unit
FROM public.draft_options o JOIN public.budget_items b ON b.option_id = o.live_id
WHERE o.id = d.option_id;

-- Publicar, repor e descartar passam a incluir a unidade
CREATE OR REPLACE FUNCTION public.apply_content(s JSONB)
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
  INSERT INTO budget_items (option_id, description, category, unit, order_index)
  SELECT option_id, description, category, unit, order_index FROM jsonb_populate_recordset(NULL::budget_items, s->'budget_items');
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_drafts_from_live()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  DELETE FROM draft_questions WHERE id IS NOT NULL;
  DELETE FROM draft_divisions WHERE id IS NOT NULL;

  INSERT INTO draft_divisions (live_id, prefix, label, subtitle, icon_type, bg_color, icon_color, is_active, order_index)
  SELECT id, prefix, label, subtitle, icon_type, bg_color, icon_color, is_active, order_index
  FROM divisions ORDER BY id;

  INSERT INTO draft_questions (live_id, index, text, type, required, help_text, unit, tip, order_index, parent_index, next_question_index)
  SELECT id, index, text, type, required, help_text, unit, tip, order_index, parent_index, next_question_index
  FROM questions ORDER BY id;

  INSERT INTO draft_options (live_id, question_id, value, label, next_question_index, is_final_answer, order_index, is_addon, addon_info)
  SELECT o.id, dq.id, o.value, o.label, o.next_question_index, o.is_final_answer, o.order_index, o.is_addon, o.addon_info
  FROM options o JOIN draft_questions dq ON dq.live_id = o.question_id ORDER BY o.id;

  UPDATE draft_options d SET parent_option_id = parent.id
  FROM options o JOIN draft_options parent ON parent.live_id = o.parent_option_id
  WHERE d.live_id = o.id;

  INSERT INTO draft_costs (option_id, cost_type, value, description)
  SELECT d.id, c.cost_type, c.value, c.description
  FROM costs c JOIN draft_options d ON d.live_id = c.option_id ORDER BY c.id;

  INSERT INTO draft_question_rules (option_id, rule_type, quantity_formula, description)
  SELECT d.id, r.rule_type, r.quantity_formula, r.description
  FROM question_rules r JOIN draft_options d ON d.live_id = r.option_id ORDER BY r.id;

  INSERT INTO draft_budget_items (option_id, description, category, unit, order_index)
  SELECT d.id, b.description, b.category, b.unit, b.order_index
  FROM budget_items b JOIN draft_options d ON d.live_id = b.option_id ORDER BY b.id;
END;
$$;
