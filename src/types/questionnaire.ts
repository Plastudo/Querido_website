import type { BudgetOverrides, SavedDivision, Unit } from './index';

// ── DB row types (mirror Supabase schema exactly) ─────────────────────────────

export interface DBQuestion {
  id: number;
  index: string;
  text: string;
  type: 'boolean' | 'numeric' | 'choice' | 'multi_choice' | 'text' | 'counter';
  required: boolean;
  help_text: string | null;
  unit: string | null;
  tip: string | null;
  order_index: number;
  parent_index: string | null;
  next_question_index: string | null;
}

export interface DBOption {
  id: number;
  question_id: number;
  value: string;
  label: string;
  next_question_index: string | null;
  is_final_answer: boolean;
  order_index: number;
  is_addon: boolean;
  addon_info: string | null;
  parent_option_id: number | null;
}

export interface DBQuestionRule {
  id: number;
  option_id: number;
  rule_type: 'fixed' | 'formula' | 'conditional';
  quantity_formula: string | null;
  description: string | null;
}

export interface DBCost {
  id: number;
  option_id: number;
  cost_type: 'material' | 'labor' | 'overhead';
  value: number;
  description: string | null;
}

export interface DBBudgetItem {
  id: number;
  option_id: number;
  description: string;
  category: string;
  unit?: Unit | null;
  order_index: number;
}

// ── Enriched types (composed in service layer) ────────────────────────────────

export interface OptionWithDetails extends DBOption {
  rules: DBQuestionRule[];
  costs: DBCost[];
  budgetItem: DBBudgetItem | null;
}

export interface QuestionWithOptions extends DBQuestion {
  options: OptionWithDetails[];
}

// ── Questionnaire runtime ─────────────────────────────────────────────────────

export type QuestionnaireAnswer = string | number;

export interface HistoryEntry {
  questionIndex: string;
  answer: QuestionnaireAnswer;
}

// ── Client budget persistence ─────────────────────────────────────────────────

export interface ClientBudget {
  id: string;
  user_id: string;
  name: string;
  region: string;
  target_budget: number | null;
  created_at: string;
  updated_at: string;
}

export interface ClientBudgetDivision {
  id: string;
  budget_id: string;
  division_id: number;
  position: number;
  answers: Record<string, QuestionnaireAnswer>;
  overrides?: BudgetOverrides;
  snapshot?: SavedDivision | null;
  saved_at: string;
  divisions?: { prefix: string | null; label: string };
}

export interface ClientBudgetWithDivisions extends ClientBudget {
  client_budget_divisions: ClientBudgetDivision[];
}

// ── Contractor budget persistence ─────────────────────────────────────────────
// A contractor budget targets one division of the project; its items mirror the system
// budget's own line items (alíneas), keyed by option_id.

/** Um PDF guardado no armazenamento privado */
export interface Attachment {
  path: string;
  name: string;
}

export interface ContractorBudget {
  id: string;
  budget_id: string;
  /** Vazios quando a proposta é para a obra toda */
  division_id: number | null;
  client_budget_division_id: string | null;
  user_id: string;
  contractor_name: string;
  /** Preço global; vazio quando há um valor por alínea */
  total_price: number | null;
  /** Vazio quando não se sabe */
  vat_included: boolean | null;
  vat_rate: number | null;
  attachment_path: string | null;
  attachment_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface ContractorBudgetItem {
  id: string;
  contractor_budget_id: string;
  /** Vazio nas propostas antigas, que são sempre de uma só divisão */
  client_budget_division_id: string | null;
  option_id: number;
  quantity: number | null;
  unit_price: number | null;
  total_price: number;
  saved_at: string;
}

export interface ContractorBudgetWithItems extends ContractorBudget {
  contractor_budget_items: ContractorBudgetItem[];
}

// ── Budget output ─────────────────────────────────────────────────────────────

export interface BudgetLineItem {
  optionId: number;
  description: string;
  category: string;
  unit: Unit | null;
  quantity: number;
  materialCost: number;
  laborCost: number;
  overheadCost: number;
  totalCost: number;
}

export interface BudgetCategory {
  name: string;
  items: BudgetLineItem[];
  subtotal: number;
}

export interface LiveBudget {
  categories: BudgetCategory[];
  totals: {
    material: number;
    labor: number;
    overhead: number;
    grand: number;
  };
}
