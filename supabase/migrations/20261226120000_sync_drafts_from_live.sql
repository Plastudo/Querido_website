-- Os rascunhos ficaram parados a 15 de agosto; o site foi editado depois disso.
-- Guarda uma cópia dos rascunhos antigos e volta a criá-los a partir do site.
-- Não altera nenhuma tabela lida pelo site.

CREATE SCHEMA draft_backup_20261226;
REVOKE ALL ON SCHEMA draft_backup_20261226 FROM PUBLIC;

CREATE TABLE draft_backup_20261226.divisions      AS TABLE public.draft_divisions;
CREATE TABLE draft_backup_20261226.questions      AS TABLE public.draft_questions;
CREATE TABLE draft_backup_20261226.options        AS TABLE public.draft_options;
CREATE TABLE draft_backup_20261226.costs          AS TABLE public.draft_costs;
CREATE TABLE draft_backup_20261226.question_rules AS TABLE public.draft_question_rules;
CREATE TABLE draft_backup_20261226.budget_items   AS TABLE public.draft_budget_items;

-- Substitui todos os rascunhos pelo conteúdo atual do site.
CREATE FUNCTION public.sync_drafts_from_live()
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

  INSERT INTO draft_budget_items (option_id, description, category, order_index)
  SELECT d.id, b.description, b.category, b.order_index
  FROM budget_items b JOIN draft_options d ON d.live_id = b.option_id ORDER BY b.id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.sync_drafts_from_live() FROM PUBLIC, anon, authenticated;

SELECT public.sync_drafts_from_live();
