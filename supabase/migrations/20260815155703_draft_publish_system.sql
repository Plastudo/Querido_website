-- ============================================================================
-- DRAFT / PUBLISH SYSTEM
-- ============================================================================
-- Today the admin editor (src/services/adminService.ts) writes directly to the
-- production tables (questions, options, costs, question_rules, budget_items,
-- divisions) that the public site reads in real time. Any admin save is live
-- instantly. This migration introduces a parallel set of draft_* tables that
-- the admin editor writes to instead, plus a publish_content() function that
-- applies pending draft changes to production, preserving existing row ids so
-- that contractor_budget_items.option_id and client_budget_divisions.division_id
-- (both ON DELETE CASCADE) keep pointing at the right rows.
-- ============================================================================

-- ── Pre-existing schema gaps, fixed as a prerequisite for this system ────────
-- Both gaps predate this migration: the app already uses these values, the
-- database just never caught up.

-- 'counter' question type is used throughout the app (QuestionnaireEditor,
-- QuestionRenderer, useSupabaseQuestionnaire, adminService, questionnaire
-- types) but was never added to the CHECK constraint.
ALTER TABLE questions DROP CONSTRAINT IF EXISTS questions_type_check;
ALTER TABLE questions ADD CONSTRAINT questions_type_check
  CHECK (type IN ('boolean', 'numeric', 'choice', 'multi_choice', 'text', 'counter'));

-- parent_option_id links an add-on option to the regular option it's attached
-- to (QuestionRenderer groups add-ons under their parent). The column was
-- referenced everywhere but never created — add-on linking has been a no-op
-- in production.
ALTER TABLE options ADD COLUMN IF NOT EXISTS parent_option_id BIGINT REFERENCES options(id) ON DELETE SET NULL;

-- ============================================================================
-- 1. Draft tables
-- ============================================================================

CREATE TABLE draft_divisions (
  id          BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  live_id     BIGINT REFERENCES divisions(id) ON DELETE SET NULL,
  deleted     BOOLEAN NOT NULL DEFAULT false,
  prefix      TEXT,                     -- no UNIQUE here: editing can transiently
                                         -- duplicate/blank prefixes; validated on publish
  label       TEXT NOT NULL,
  subtitle    TEXT NOT NULL DEFAULT '',
  icon_type   TEXT NOT NULL DEFAULT 'outros',
  bg_color    TEXT NOT NULL DEFAULT 'rgb(241, 236, 236)',
  icon_color  TEXT NOT NULL DEFAULT 'rgb(122, 90, 90)',
  is_active   BOOLEAN NOT NULL DEFAULT true,
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE draft_questions (
  id                    BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  live_id               BIGINT REFERENCES questions(id) ON DELETE SET NULL,
  deleted               BOOLEAN NOT NULL DEFAULT false,
  index                 TEXT NOT NULL UNIQUE,
  text                  TEXT NOT NULL,
  type                  TEXT NOT NULL CHECK (type IN ('boolean', 'numeric', 'choice', 'multi_choice', 'text', 'counter')),
  required              BOOLEAN DEFAULT true,
  help_text             TEXT,
  unit                  TEXT CHECK (unit IN ('m2', 'ml', 'un', 'vg', 'm3') OR unit IS NULL),
  tip                   TEXT,
  order_index           INT,
  parent_index          TEXT,
  next_question_index   TEXT,
  created_at            TIMESTAMPTZ DEFAULT now(),
  updated_at            TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE draft_options (
  id                    BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  live_id               BIGINT REFERENCES options(id) ON DELETE SET NULL,
  deleted               BOOLEAN NOT NULL DEFAULT false,
  question_id           BIGINT NOT NULL REFERENCES draft_questions(id) ON DELETE CASCADE,
  value                 TEXT NOT NULL,
  label                 TEXT NOT NULL,
  next_question_index   TEXT,
  is_final_answer       BOOLEAN DEFAULT false,
  order_index           INT,
  is_addon              BOOLEAN NOT NULL DEFAULT false,
  addon_info            TEXT,
  parent_option_id      BIGINT REFERENCES draft_options(id) ON DELETE SET NULL,
  created_at            TIMESTAMPTZ DEFAULT now(),
  updated_at            TIMESTAMPTZ DEFAULT now(),
  UNIQUE(question_id, value)
);

-- draft_costs / draft_question_rules / draft_budget_items have no live_id or
-- deleted column: on publish they are always replaced wholesale for the
-- option in question (delete + insert), same as adminService.saveQuestion
-- already does against production today.

CREATE TABLE draft_costs (
  id          BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  option_id   BIGINT NOT NULL REFERENCES draft_options(id) ON DELETE CASCADE,
  cost_type   TEXT NOT NULL CHECK (cost_type IN ('material', 'labor', 'overhead')),
  value       DECIMAL(10, 2) NOT NULL,
  description TEXT,
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE draft_question_rules (
  id                BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  option_id         BIGINT NOT NULL REFERENCES draft_options(id) ON DELETE CASCADE,
  rule_type         TEXT NOT NULL CHECK (rule_type IN ('fixed', 'formula', 'conditional')),
  quantity_formula  TEXT,
  description       TEXT,
  created_at        TIMESTAMPTZ DEFAULT now(),
  updated_at        TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE draft_budget_items (
  id          BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  option_id   BIGINT NOT NULL REFERENCES draft_options(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  category    TEXT,
  order_index INT,
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_draft_questions_index      ON draft_questions(index);
CREATE INDEX idx_draft_questions_live       ON draft_questions(live_id);
CREATE INDEX idx_draft_options_question     ON draft_options(question_id);
CREATE INDEX idx_draft_options_live         ON draft_options(live_id);
CREATE INDEX idx_draft_costs_option         ON draft_costs(option_id);
CREATE INDEX idx_draft_question_rules_option ON draft_question_rules(option_id);
CREATE INDEX idx_draft_budget_items_option  ON draft_budget_items(option_id);
CREATE INDEX idx_draft_divisions_live       ON draft_divisions(live_id);

-- ============================================================================
-- 2. Backfill: draft tables start out as a mirror of current production data
-- ============================================================================

INSERT INTO draft_divisions (live_id, deleted, prefix, label, subtitle, icon_type, bg_color, icon_color, is_active, order_index)
SELECT id, false, prefix, label, subtitle, icon_type, bg_color, icon_color, is_active, order_index
FROM divisions;

INSERT INTO draft_questions (live_id, deleted, index, text, type, required, help_text, unit, tip, order_index, parent_index, next_question_index)
SELECT id, false, index, text, type, required, help_text, unit, tip, order_index, parent_index, next_question_index
FROM questions;

INSERT INTO draft_options (live_id, deleted, question_id, value, label, next_question_index, is_final_answer, order_index, is_addon, addon_info, parent_option_id)
SELECT o.id, false, dq.id, o.value, o.label, o.next_question_index, o.is_final_answer, o.order_index, o.is_addon, o.addon_info, NULL
FROM options o
JOIN draft_questions dq ON dq.live_id = o.question_id;

-- parent_option_id backfilled as NULL above; resolve it now that every
-- draft_options row exists, carrying over any real values production had.
UPDATE draft_options d
SET parent_option_id = parent.id
FROM options o
JOIN draft_options parent ON parent.live_id = o.parent_option_id
WHERE d.live_id = o.id AND o.parent_option_id IS NOT NULL;

INSERT INTO draft_costs (option_id, cost_type, value, description)
SELECT do_.id, c.cost_type, c.value, c.description
FROM costs c
JOIN draft_options do_ ON do_.live_id = c.option_id;

INSERT INTO draft_question_rules (option_id, rule_type, quantity_formula, description)
SELECT do_.id, qr.rule_type, qr.quantity_formula, qr.description
FROM question_rules qr
JOIN draft_options do_ ON do_.live_id = qr.option_id;

INSERT INTO draft_budget_items (option_id, description, category, order_index)
SELECT do_.id, bi.description, bi.category, bi.order_index
FROM budget_items bi
JOIN draft_options do_ ON do_.live_id = bi.option_id;

-- ============================================================================
-- 3. RLS: admin-only, no public access at all (drafts are never shown to clients)
-- ============================================================================

ALTER TABLE draft_divisions      ENABLE ROW LEVEL SECURITY;
ALTER TABLE draft_questions      ENABLE ROW LEVEL SECURITY;
ALTER TABLE draft_options        ENABLE ROW LEVEL SECURITY;
ALTER TABLE draft_costs          ENABLE ROW LEVEL SECURITY;
ALTER TABLE draft_question_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE draft_budget_items   ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin_all_draft_divisions"      ON draft_divisions      FOR ALL USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "admin_all_draft_questions"      ON draft_questions      FOR ALL USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "admin_all_draft_options"        ON draft_options        FOR ALL USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "admin_all_draft_costs"          ON draft_costs          FOR ALL USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "admin_all_draft_question_rules" ON draft_question_rules FOR ALL USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "admin_all_draft_budget_items"   ON draft_budget_items   FOR ALL USING (is_admin()) WITH CHECK (is_admin());

-- ============================================================================
-- 4. publish_content(): applies all pending draft changes to production
-- ============================================================================
-- Single PL/pgSQL function body => runs as one implicit transaction, so this
-- is atomic by construction: any exception rolls back everything.

CREATE OR REPLACE FUNCTION publish_content()
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_division  RECORD;
  v_question  RECORD;
  v_option    RECORD;
  v_new_id    BIGINT;
  v_divisions_published INT := 0;
  v_divisions_deleted   INT := 0;
  v_questions_published INT := 0;
  v_questions_deleted   INT := 0;
  v_options_published   INT := 0;
  v_options_deleted     INT := 0;
BEGIN
  -- a. Access guard: admin in the browser, or CI's service_role key (no user JWT).
  IF NOT (is_admin() OR auth.role() = 'service_role') THEN
    RAISE EXCEPTION 'Apenas administradores podem publicar alterações';
  END IF;

  -- b. Divisions first — nothing else depends on them existing.
  FOR v_division IN SELECT * FROM draft_divisions WHERE deleted = true LOOP
    IF v_division.live_id IS NOT NULL THEN
      -- Cascades to client_budget_divisions: pre-existing risk, not introduced
      -- by this migration. Worth a future iteration: ON DELETE SET NULL on
      -- client_budget_divisions.division_id, or block deleting a division
      -- that still has client budgets pointing at it.
      DELETE FROM divisions WHERE id = v_division.live_id;
      v_divisions_deleted := v_divisions_deleted + 1;
    END IF;
    DELETE FROM draft_divisions WHERE id = v_division.id;
  END LOOP;

  FOR v_division IN SELECT * FROM draft_divisions WHERE deleted = false LOOP
    IF v_division.live_id IS NOT NULL THEN
      UPDATE divisions SET
        prefix      = v_division.prefix,
        label       = v_division.label,
        subtitle    = v_division.subtitle,
        icon_type   = v_division.icon_type,
        bg_color    = v_division.bg_color,
        icon_color  = v_division.icon_color,
        is_active   = v_division.is_active,
        order_index = v_division.order_index
      WHERE id = v_division.live_id;
    ELSE
      INSERT INTO divisions (prefix, label, subtitle, icon_type, bg_color, icon_color, is_active, order_index)
      VALUES (v_division.prefix, v_division.label, v_division.subtitle, v_division.icon_type,
              v_division.bg_color, v_division.icon_color, v_division.is_active, v_division.order_index)
      RETURNING id INTO v_new_id;
      UPDATE draft_divisions SET live_id = v_new_id WHERE id = v_division.id;
    END IF;
    v_divisions_published := v_divisions_published + 1;
  END LOOP;
  -- Two non-null divisions ending up with the same prefix hits production's
  -- UNIQUE(prefix) and raises here, aborting (and rolling back) the whole
  -- publish with Postgres's own error — deliberately not pre-validated above.

  -- c. Delete tombstoned options, then questions (options first so a question
  --    delete's production cascade never races an option row we still expect
  --    to touch individually).
  FOR v_option IN SELECT * FROM draft_options WHERE deleted = true LOOP
    IF v_option.live_id IS NOT NULL THEN
      -- Cascades to costs/question_rules/budget_items/contractor_budget_items.
      -- The contractor_budget_items cascade is a pre-existing risk, not
      -- introduced here — future iteration: ON DELETE SET NULL instead of
      -- CASCADE on contractor_budget_items.option_id.
      DELETE FROM options WHERE id = v_option.live_id;
      v_options_deleted := v_options_deleted + 1;
    END IF;
    DELETE FROM draft_options WHERE id = v_option.id;
  END LOOP;

  FOR v_question IN SELECT * FROM draft_questions WHERE deleted = true LOOP
    IF v_question.live_id IS NOT NULL THEN
      DELETE FROM questions WHERE id = v_question.live_id;
      v_questions_deleted := v_questions_deleted + 1;
    END IF;
    DELETE FROM draft_questions WHERE id = v_question.id;
  END LOOP;

  -- d. Publish questions.
  FOR v_question IN SELECT * FROM draft_questions WHERE deleted = false LOOP
    IF v_question.live_id IS NOT NULL THEN
      UPDATE questions SET
        index               = v_question.index,
        text                = v_question.text,
        type                = v_question.type,
        required            = v_question.required,
        help_text           = v_question.help_text,
        unit                = v_question.unit,
        tip                 = v_question.tip,
        order_index         = v_question.order_index,
        parent_index        = v_question.parent_index,
        next_question_index = v_question.next_question_index,
        updated_at          = now()
      WHERE id = v_question.live_id;
    ELSE
      INSERT INTO questions (index, text, type, required, help_text, unit, tip, order_index, parent_index, next_question_index)
      VALUES (v_question.index, v_question.text, v_question.type, v_question.required,
              v_question.help_text, v_question.unit, v_question.tip, v_question.order_index,
              v_question.parent_index, v_question.next_question_index)
      RETURNING id INTO v_new_id;
      UPDATE draft_questions SET live_id = v_new_id WHERE id = v_question.id;
    END IF;
    v_questions_published := v_questions_published + 1;
  END LOOP;

  -- e. Publish options (after d, so each option's parent question already has
  --    a live_id) plus their costs/rules/budget_items, replaced wholesale.
  FOR v_option IN
    SELECT o.*, q.live_id AS question_live_id
    FROM draft_options o
    JOIN draft_questions q ON q.id = o.question_id
    WHERE o.deleted = false
  LOOP
    IF v_option.live_id IS NOT NULL THEN
      UPDATE options SET
        question_id          = v_option.question_live_id,
        value                = v_option.value,
        label                = v_option.label,
        next_question_index  = v_option.next_question_index,
        is_final_answer      = v_option.is_final_answer,
        order_index          = v_option.order_index,
        is_addon             = v_option.is_addon,
        addon_info           = v_option.addon_info,
        updated_at           = now()
      WHERE id = v_option.live_id;
    ELSE
      INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index, is_addon, addon_info)
      VALUES (v_option.question_live_id, v_option.value, v_option.label, v_option.next_question_index,
              v_option.is_final_answer, v_option.order_index, v_option.is_addon, v_option.addon_info)
      RETURNING id INTO v_new_id;
      UPDATE draft_options SET live_id = v_new_id WHERE id = v_option.id;
    END IF;
    v_options_published := v_options_published + 1;
  END LOOP;

  -- Second pass for parent_option_id: resolved after every option in this
  -- publish has a live_id, regardless of parent/child ordering above.
  UPDATE options prod SET parent_option_id = parent_live.live_id
  FROM draft_options child
  LEFT JOIN draft_options parent_live ON parent_live.id = child.parent_option_id
  WHERE child.deleted = false
    AND child.live_id = prod.id
    AND prod.parent_option_id IS DISTINCT FROM parent_live.live_id;

  -- Replace costs/question_rules/budget_items wholesale for every published option.
  FOR v_option IN SELECT * FROM draft_options WHERE deleted = false LOOP
    DELETE FROM costs          WHERE option_id = v_option.live_id;
    DELETE FROM question_rules WHERE option_id = v_option.live_id;
    DELETE FROM budget_items   WHERE option_id = v_option.live_id;

    INSERT INTO costs (option_id, cost_type, value, description)
    SELECT v_option.live_id, cost_type, value, description FROM draft_costs WHERE option_id = v_option.id;

    INSERT INTO question_rules (option_id, rule_type, quantity_formula, description)
    SELECT v_option.live_id, rule_type, quantity_formula, description FROM draft_question_rules WHERE option_id = v_option.id;

    INSERT INTO budget_items (option_id, description, category, order_index)
    SELECT v_option.live_id, description, category, order_index FROM draft_budget_items WHERE option_id = v_option.id;
  END LOOP;

  -- f. Summary for the caller.
  RETURN json_build_object(
    'divisions_published', v_divisions_published,
    'divisions_deleted',   v_divisions_deleted,
    'questions_published', v_questions_published,
    'questions_deleted',   v_questions_deleted,
    'options_published',   v_options_published,
    'options_deleted',     v_options_deleted
  );
END;
$$;

GRANT EXECUTE ON FUNCTION publish_content() TO authenticated;
GRANT EXECUTE ON FUNCTION publish_content() TO service_role;
