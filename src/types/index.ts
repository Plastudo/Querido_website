// ─── Enums ────────────────────────────────────────────────────────────────────

export type QuestionType = 'single_select' | 'multi_select' | 'number' | 'text';

export type BudgetCategory = 'material' | 'labor';

export type Unit = 'm2' | 'ml' | 'm3' | 'un' | 'hr' | 'vb';

export type Region = 'Norte' | 'Centro' | 'LisboaSul';

// ─── Pricing ──────────────────────────────────────────────────────────────────

export interface PriceEntry {
  min: number;
  avg: number;
  max: number;
}

export type RegionalPrices = Record<Region, PriceEntry>;

// ─── Questions ────────────────────────────────────────────────────────────────

export interface QuestionOption {
  value: string;
  label: string;
  description?: string;
}

/** Show this question only when the condition is met */
export interface QuestionCondition {
  /** ID of the question whose answer is being checked */
  questionId: string;
  /** The answer value(s) that must be present for this question to appear */
  values: string[];
}

/** Describes how a question contributes to a budget item */
export interface BudgetItemGenerator {
  /** ID of the BudgetItem template this question feeds into */
  budgetItemId: string;
  /** How the answer maps to quantity — 'direct' uses the answer as-is */
  mapping: 'direct' | 'lookup';
  /** Optional lookup table: answer value → quantity multiplier */
  lookupTable?: Record<string, number>;
}

export interface Question {
  id: string;
  type: QuestionType;
  label: string;
  hint?: string;
  options?: QuestionOption[];        // required for single_select / multi_select
  conditions?: QuestionCondition[];  // if absent, always shown
  generates?: BudgetItemGenerator[]; // budget items this question drives
}

// ─── Questionnaire state ──────────────────────────────────────────────────────

export type Answers = Record<string, string | string[] | number>;

export interface QuestionnaireState {
  currentStep: number;
  answers: Answers;
  generatedBudgetItemIds: string[];
}

// ─── Budget ───────────────────────────────────────────────────────────────────

export interface BudgetItem {
  id: string;
  category: BudgetCategory;
  name: string;
  unit: Unit;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  /** Fields the user is allowed to edit manually */
  editableFields: Array<'quantity' | 'unitPrice'>;
  /** Per-item cost split (material/labor/overhead can all be non-zero on the
   *  same item — e.g. an appliance's unit cost plus its installation). Optional
   *  because producers that only ever set a single `category` (the manual
   *  budget editor, the legacy questionnaire flow) don't populate these. */
  materialCost?: number;
  laborCost?: number;
  overheadCost?: number;
}

export interface BudgetSection {
  title: string;
  items: BudgetItem[];
}

export interface Budget {
  sections: BudgetSection[];
  totalPrice: number;
  breakdown?: { material: number; labor: number; overhead: number };
}

// ─── Multi-division project ───────────────────────────────────────────────────

/** Edição manual de uma alínea; `materialCost` é por unidade, em preço base. */
export interface ItemOverride {
  quantity?: number;
  materialCost?: number;
}

/** Edições manuais de uma divisão, por id de alínea (option_id). */
export type BudgetOverrides = Record<string, ItemOverride>;

export interface ProjectDivision {
  /** Identifica esta divisão na obra; o mesmo que client_budget_divisions.id */
  id: string;
  /** Tipo de divisão (divisions.prefix); pode repetir-se na mesma obra */
  workType: string;
  label: string;
  /** Nome dado pelo cliente; sem ele usa-se o automático (ver divisionNames) */
  name?: string;
  budget: Budget;
  /** Raw questionnaire answers — used for Supabase persistence and budget recalculation */
  answers?: Record<string, string | number>;
  overrides?: BudgetOverrides;
}

/** O que o cliente guardou, com os preços desse dia. Não depende do questionário atual. */
export interface SavedDivision {
  label: string;
  name?: string;
  budget: Budget;
}

export interface Project {
  /** Nome dado pelo cliente; sem ele usa-se o automático */
  name?: string;
  region: Region;
  divisions: ProjectDivision[];
  /** Orçamento alvo definido pelo cliente, usado para comparação no gráfico */
  targetBudget?: number | null;
}
