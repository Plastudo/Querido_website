-- Restructure contractor budgets to match how the system budget itself is broken
-- down: each contractor_budgets row now targets ONE division (chosen by the user
-- when the project has more than one), and carries a value per line item (alínea)
-- already present in the system's budget for that division — instead of a single
-- division-level total. Line items are matched via option_id, the same id
-- BudgetItem.id already uses (see src/utils/budgetConverter.ts: `id: String(item.optionId)`).
--
-- Both tables from the previous migration are still empty (feature just shipped,
-- no data yet), so this is a safe structural change rather than a data migration.

ALTER TABLE contractor_budgets
  ADD COLUMN division_id BIGINT NOT NULL REFERENCES divisions(id) ON DELETE CASCADE;

CREATE INDEX idx_contractor_budgets_division ON contractor_budgets(division_id);

DROP TABLE IF EXISTS contractor_budget_divisions;

CREATE TABLE contractor_budget_items (
  id                    UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  contractor_budget_id  UUID    NOT NULL REFERENCES contractor_budgets(id) ON DELETE CASCADE,
  option_id             BIGINT  NOT NULL REFERENCES options(id)            ON DELETE CASCADE,
  quantity              NUMERIC(10, 2),
  unit_price            NUMERIC(10, 2),
  total_price           NUMERIC(10, 2) NOT NULL CHECK (total_price >= 0),
  saved_at              TIMESTAMPTZ DEFAULT now(),
  UNIQUE(contractor_budget_id, option_id)
);

CREATE INDEX idx_contractor_budget_items_cb ON contractor_budget_items(contractor_budget_id);

ALTER TABLE contractor_budget_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_manage_own_contractor_budget_items"
  ON contractor_budget_items FOR ALL
  USING  (contractor_budget_id IN (SELECT id FROM contractor_budgets WHERE user_id = auth.uid()))
  WITH CHECK (contractor_budget_id IN (SELECT id FROM contractor_budgets WHERE user_id = auth.uid()));

-- _touch_contractor_budget_updated_at() already exists from the previous migration
-- and is table-agnostic (keys off NEW.contractor_budget_id), so it's reused as-is.
CREATE TRIGGER trg_touch_contractor_budget_on_item
  AFTER INSERT OR UPDATE ON contractor_budget_items
  FOR EACH ROW EXECUTE FUNCTION _touch_contractor_budget_updated_at();
