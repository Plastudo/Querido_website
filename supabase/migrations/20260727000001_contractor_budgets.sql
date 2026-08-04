-- Contractor-submitted budgets, for comparison against the system estimate.
-- Mirrors the client_budgets / client_budget_divisions pattern:
-- contractor_budgets = one row per contractor quote on a project (client_budgets)
-- contractor_budget_divisions = one row per category (divisions) within that quote

CREATE TABLE contractor_budgets (
  id              UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_id       UUID    NOT NULL REFERENCES client_budgets(id) ON DELETE CASCADE,
  user_id         UUID    NOT NULL REFERENCES auth.users(id)      ON DELETE CASCADE,
  contractor_name TEXT    NOT NULL,
  created_at      TIMESTAMPTZ DEFAULT now(),
  updated_at      TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE contractor_budget_divisions (
  id                    UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  contractor_budget_id  UUID    NOT NULL REFERENCES contractor_budgets(id) ON DELETE CASCADE,
  division_id           BIGINT  NOT NULL REFERENCES divisions(id)          ON DELETE CASCADE,
  quantity              NUMERIC(10, 2),
  unit_price            NUMERIC(10, 2),
  total_price           NUMERIC(10, 2) NOT NULL CHECK (total_price >= 0),
  saved_at              TIMESTAMPTZ DEFAULT now(),
  UNIQUE(contractor_budget_id, division_id)
);

CREATE INDEX idx_contractor_budgets_budget      ON contractor_budgets(budget_id);
CREATE INDEX idx_contractor_budgets_user        ON contractor_budgets(user_id);
CREATE INDEX idx_contractor_budget_divs_cb       ON contractor_budget_divisions(contractor_budget_id);

-- RLS — users see and manage only their own data; admins have no access.
ALTER TABLE contractor_budgets          ENABLE ROW LEVEL SECURITY;
ALTER TABLE contractor_budget_divisions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_manage_own_contractor_budgets"
  ON contractor_budgets FOR ALL
  USING  (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "users_manage_own_contractor_budget_divisions"
  ON contractor_budget_divisions FOR ALL
  USING  (contractor_budget_id IN (SELECT id FROM contractor_budgets WHERE user_id = auth.uid()))
  WITH CHECK (contractor_budget_id IN (SELECT id FROM contractor_budgets WHERE user_id = auth.uid()));

-- Keep updated_at current whenever a division line is saved
CREATE OR REPLACE FUNCTION _touch_contractor_budget_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  UPDATE contractor_budgets SET updated_at = now() WHERE id = NEW.contractor_budget_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_touch_contractor_budget_on_division
  AFTER INSERT OR UPDATE ON contractor_budget_divisions
  FOR EACH ROW EXECUTE FUNCTION _touch_contractor_budget_updated_at();
