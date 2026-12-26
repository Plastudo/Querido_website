import { useState, useEffect, useMemo, useCallback } from 'react';
import { fetchQuestionnaire, type ContentSource } from '../services/questionnaireService';
import { evaluateFormula, toNumericAnswers } from '../utils/formulaEvaluator';
import type {
  QuestionWithOptions,
  OptionWithDetails,
  HistoryEntry,
  QuestionnaireAnswer,
  LiveBudget,
  BudgetLineItem,
  BudgetCategory,
} from '../types/questionnaire';

// ── Index sort (version-style: "1.1" < "1.1.1" < "1.2") ──────────────────────

function compareIndex(a: string, b: string): number {
  const ap = a.split('.').map(Number);
  const bp = b.split('.').map(Number);
  for (let i = 0; i < Math.max(ap.length, bp.length); i++) {
    const ai = ap[i] ?? -1;
    const bi = bp[i] ?? -1;
    if (ai !== bi) return ai - bi;
  }
  return 0;
}

// ── Helpers for loading saved budgets ────────────────────────────────────────

export function answersToHistory(answers: Record<string, string | number>): HistoryEntry[] {
  return Object.entries(answers).map(([questionIndex, answer]) => ({ questionIndex, answer }));
}

// ── Budget builder ─────────────────────────────────────────────────────────────

export function buildBudget(
  questions: QuestionWithOptions[],
  history: HistoryEntry[],
): LiveBudget {
  const answeredSet = new Map(history.map(e => [e.questionIndex, e.answer]));
  const numericAnswers = toNumericAnswers(Object.fromEntries(answeredSet));
  const lineItems: BudgetLineItem[] = [];
  const questionMap = new Map(questions.map(q => [q.index, q]));

  for (const { questionIndex, answer } of history) {
    const question = questionMap.get(questionIndex);
    if (!question) continue;

    if (question.type === 'multi_choice') {
      // answer is JSON array of selected values (e.g. '["v1","v2"]')
      let selected: string[] = [];
      try { selected = JSON.parse(String(answer)); } catch { selected = [String(answer)]; }
      for (const val of selected) {
        const opt = question.options.find(o => o.value === val);
        if (!opt?.budgetItem || !opt.costs.length) continue;
        const quantity = resolveQuantity(opt, numericAnswers);
        if (quantity <= 0) continue;
        const material  = costOf(opt, 'material')  * quantity;
        const labor     = costOf(opt, 'labor')     * quantity;
        const overhead  = costOf(opt, 'overhead')  * quantity;
        lineItems.push({
          optionId: opt.id, description: opt.budgetItem.description,
          category: opt.budgetItem.category, unit: opt.budgetItem.unit ?? null, quantity,
          materialCost: material, laborCost: labor, overheadCost: overhead,
          totalCost: material + labor + overhead,
        });
      }
      continue;
    }

    // Counter questions — counts stored as JSON {option_value: qty}
    if (question.type === 'counter') {
      let counts: Record<string, number> = {};
      try { counts = JSON.parse(String(answer)); } catch { /* not JSON */ }
      for (const opt of question.options) {
        const qty = counts[opt.value] ?? 0;
        if (qty <= 0 || !opt.budgetItem || !opt.costs.length) continue;
        const material  = costOf(opt, 'material')  * qty;
        const labor     = costOf(opt, 'labor')     * qty;
        const overhead  = costOf(opt, 'overhead')  * qty;
        lineItems.push({
          optionId: opt.id, description: opt.budgetItem.description,
          category: opt.budgetItem.category, unit: opt.budgetItem.unit ?? null, quantity: qty,
          materialCost: material, laborCost: labor, overheadCost: overhead,
          totalCost: material + labor + overhead,
        });
      }
      continue;
    }

    // Only choice/boolean questions drive budget items
    if (question.type !== 'choice' && question.type !== 'boolean') continue;

    // Answer may be a JSON array when option + linked add-ons were selected
    let selectedValues: string[];
    try {
      const parsed = JSON.parse(String(answer));
      selectedValues = Array.isArray(parsed) ? parsed : [String(answer)];
    } catch {
      selectedValues = [String(answer)];
    }

    for (const val of selectedValues) {
      const opt = question.options.find(o => o.value === val);
      if (!opt?.budgetItem || !opt.costs.length) continue;
      const quantity = resolveQuantity(opt, numericAnswers);
      if (quantity <= 0) continue;
      const material  = costOf(opt, 'material')  * quantity;
      const labor     = costOf(opt, 'labor')     * quantity;
      const overhead  = costOf(opt, 'overhead')  * quantity;
      lineItems.push({
        optionId:     opt.id,
        description:  opt.budgetItem.description,
        category:     opt.budgetItem.category,
        unit:         opt.budgetItem.unit ?? null,
        quantity,
        materialCost: material,
        laborCost:    labor,
        overheadCost: overhead,
        totalCost:    material + labor + overhead,
      });
    }
  }

  // Group by category
  const catMap = new Map<string, BudgetLineItem[]>();
  for (const item of lineItems) {
    const list = catMap.get(item.category) ?? [];
    list.push(item);
    catMap.set(item.category, list);
  }

  const categories: BudgetCategory[] = [...catMap.entries()].map(([name, items]) => ({
    name,
    items,
    subtotal: items.reduce((s, i) => s + i.totalCost, 0),
  }));

  const totals = lineItems.reduce(
    (acc, i) => ({
      material: acc.material + i.materialCost,
      labor:    acc.labor    + i.laborCost,
      overhead: acc.overhead + i.overheadCost,
      grand:    acc.grand    + i.totalCost,
    }),
    { material: 0, labor: 0, overhead: 0, grand: 0 },
  );

  return { categories, totals };
}

function resolveQuantity(
  option: OptionWithDetails,
  numericAnswers: Record<string, number>,
): number {
  const rule = option.rules[0];
  if (!rule) return 1;
  if (rule.rule_type === 'fixed') return Number(rule.quantity_formula) || 1;
  if (rule.rule_type === 'formula' && rule.quantity_formula) {
    return evaluateFormula(rule.quantity_formula, numericAnswers);
  }
  return 1;
}

function costOf(
  option: OptionWithDetails,
  type: 'material' | 'labor' | 'overhead',
): number {
  return option.costs.find(c => c.cost_type === type)?.value ?? 0;
}

// ── Navigation helpers ────────────────────────────────────────────────────────

/** Próxima pergunta depois de `index`, ao mesmo nível ou acima. */
function nextInOrder(index: string, allQuestions: QuestionWithOptions[]): string | null {
  const depth = index.split('.').length;
  return allQuestions
    .filter(q => q.index.split('.').length <= depth && compareIndex(q.index, index) > 0)
    .sort((a, b) => compareIndex(a.index, b.index))[0]?.index ?? null;
}

function nextQuestionIndex(
  current: QuestionWithOptions,
  selectedOption: OptionWithDetails | null,
  allQuestions: QuestionWithOptions[],
): string | null {
  // A opção escolhida manda; depois a própria pergunta
  const target = selectedOption?.next_question_index || current.next_question_index;
  if (target) {
    // Se a pergunta indicada já não existir, segue para a próxima em vez de ficar em branco
    return allQuestions.some(q => q.index === target) ? target : nextInOrder(target, allQuestions);
  }

  const siblings = allQuestions
    .filter(q => q.parent_index === current.parent_index && compareIndex(q.index, current.index) > 0)
    .sort((a, b) => compareIndex(a.index, b.index));

  // Só termina antes do fim com uma opção marcada como final
  return siblings[0]?.index ?? nextInOrder(current.index, allQuestions);
}

// ── Temas (separadores do orçamento) ──────────────────────────────────────────

/** Temas do questionário e o progresso (0–1) em cada pergunta. */
function questionThemes(allQuestions: QuestionWithOptions[]) {
  const sorted = [...allQuestions].sort((a, b) => compareIndex(a.index, b.index));
  const byIndex = new Map(sorted.map(q => [q.index, q]));

  const rootOf = (q: QuestionWithOptions): QuestionWithOptions => {
    const parent = q.parent_index ? byIndex.get(q.parent_index) : undefined;
    return parent && compareIndex(parent.index, q.index) < 0 ? rootOf(parent) : q;
  };

  const categories = new Map<string, string>();
  for (const q of sorted) {
    const root = rootOf(q).index;
    const category = q.options.find(o => o.budgetItem?.category)?.budgetItem?.category;
    if (category && !categories.has(root)) categories.set(root, category);
  }

  const names: string[] = [];
  const themeOfRoot = new Map<string, number>();
  for (const q of sorted) {
    if (rootOf(q) !== q) continue;
    const previous = names[names.length - 1];
    const name = categories.get(q.index) ?? previous ?? (q.type === 'numeric' ? 'Área' : 'Início');
    if (name !== previous) names.push(name);
    themeOfRoot.set(q.index, names.length - 1);
  }

  const members = names.map(() => [] as string[]);
  for (const q of sorted) members[themeOfRoot.get(rootOf(q).index)!].push(q.index);

  const positions = new Map<string, { theme: number; progress: number }>();
  members.forEach((indexes, theme) => indexes.forEach((index, i) => {
    positions.set(index, { theme, progress: (theme + i / indexes.length) / names.length });
  }));

  return { names, positions };
}

// ── Hook public interface ─────────────────────────────────────────────────────

export interface UseSupabaseQuestionnaireReturn {
  currentQuestion: QuestionWithOptions | null;
  /** Answers derived from history — keyed by question index */
  answers: Record<string, QuestionnaireAnswer>;
  /** Última resposta dada à pergunta atual, mesmo depois de voltar atrás */
  savedAnswer: QuestionnaireAnswer | undefined;
  budget: LiveBudget;
  /** 0–100 */
  progress: number;
  themes: string[];
  currentTheme: number;
  isLoading: boolean;
  isComplete: boolean;
  error: string | null;
  canGoBack: boolean;
  /** Call for boolean and choice questions (pass addonOptions when linked add-ons are selected) */
  answerWithOption: (option: OptionWithDetails, addonOptions?: OptionWithDetails[]) => void;
  /** Call for multi_choice questions */
  answerMulti: (values: string[], options: OptionWithDetails[]) => void;
  /** Call for numeric questions */
  answerNumeric: (value: number) => void;
  /** Call for text questions */
  answerText: (value: string) => void;
  /** Call for counter questions */
  answerCounter: (counts: Record<string, number>) => void;
  goBack: () => void;
  restart: () => void;
}

/**
 * Core hook for the Supabase-backed dynamic questionnaire.
 *
 * @param prefix - Optional question index prefix, e.g. '1' for all 1.x questions.
 *                 Pass undefined to load the entire questionnaire.
 */
export function useSupabaseQuestionnaire(
  prefix?: string,
  source: ContentSource = 'live',
): UseSupabaseQuestionnaireReturn {
  const [questions, setQuestions]     = useState<QuestionWithOptions[]>([]);
  const [isLoading, setIsLoading]     = useState(true);
  const [error, setError]             = useState<string | null>(null);
  const [history, setHistory]         = useState<HistoryEntry[]>([]);
  const [savedAnswers, setSavedAnswers] = useState<Record<string, QuestionnaireAnswer>>({});
  const [currentIndex, setCurrentIndex] = useState<string | null>(null);
  const [isComplete, setIsComplete]   = useState(false);

  const questionMap = useMemo(
    () => new Map(questions.map(q => [q.index, q])),
    [questions],
  );

  useEffect(() => {
    setIsLoading(true);
    setError(null);
    setHistory([]);
    setSavedAnswers({});
    setIsComplete(false);

    fetchQuestionnaire(prefix, source)
      .then(data => {
        setQuestions(data);
        setCurrentIndex(data[0]?.index ?? null);
      })
      .catch(err => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setIsLoading(false));
  }, [prefix, source]);

  const currentQuestion = currentIndex ? (questionMap.get(currentIndex) ?? null) : null;

  const answers = useMemo(
    () => Object.fromEntries(history.map(e => [e.questionIndex, e.answer])),
    [history],
  );

  const budget = useMemo(() => buildBudget(questions, history), [questions, history]);

  const { names: themes, positions } = useMemo(() => questionThemes(questions), [questions]);
  const position = currentIndex ? positions.get(currentIndex) : undefined;
  const progress = isComplete ? 100 : Math.min(99, Math.round((position?.progress ?? 0) * 100));

  const advance = useCallback(
    (answer: QuestionnaireAnswer, option: OptionWithDetails | null) => {
      if (!currentQuestion || isComplete) return;

      const entry: HistoryEntry = { questionIndex: currentQuestion.index, answer };
      setHistory(prev => [...prev, entry]);
      setSavedAnswers(prev => ({ ...prev, [entry.questionIndex]: answer }));

      if (option?.is_final_answer) {
        setIsComplete(true);
        return;
      }

      const next = nextQuestionIndex(currentQuestion, option, questions);
      if (!next) {
        setIsComplete(true);
      } else {
        setCurrentIndex(next);
      }
    },
    [currentQuestion, questions, isComplete],
  );

  const answerWithOption = useCallback(
    (option: OptionWithDetails, addonOptions?: OptionWithDetails[]) => {
      if (addonOptions && addonOptions.length > 0) {
        const allValues = [option.value, ...addonOptions.map(o => o.value)];
        advance(JSON.stringify(allValues), option);
      } else {
        advance(option.value, option);
      }
    },
    [advance],
  );

  const answerMulti = useCallback(
    (values: string[], _options: OptionWithDetails[]) => advance(JSON.stringify(values), null),
    [advance],
  );

  const answerNumeric = useCallback(
    (value: number) => advance(value, null),
    [advance],
  );

  const answerText = useCallback(
    (value: string) => advance(value, null),
    [advance],
  );

  const answerCounter = useCallback(
    (counts: Record<string, number>) => advance(JSON.stringify(counts), null),
    [advance],
  );

  const goBack = useCallback(() => {
    setHistory(prev => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setCurrentIndex(last.questionIndex);
      setIsComplete(false);
      return prev.slice(0, -1);
    });
  }, []);

  const restart = useCallback(() => {
    setHistory([]);
    setSavedAnswers({});
    setCurrentIndex(questions[0]?.index ?? null);
    setIsComplete(false);
  }, [questions]);

  return {
    currentQuestion,
    answers,
    savedAnswer: currentIndex ? savedAnswers[currentIndex] : undefined,
    budget,
    progress,
    themes,
    currentTheme: position?.theme ?? 0,
    isLoading,
    isComplete,
    error,
    canGoBack: history.length > 0,
    answerWithOption,
    answerMulti,
    answerNumeric,
    answerText,
    answerCounter,
    goBack,
    restart,
  };
}
