import { supabase } from '../lib/supabase';
import type { DBBudgetItem, DBCost, DBOption, DBQuestion, DBQuestionRule, OptionWithDetails, QuestionWithOptions } from '../types/questionnaire';

export type ContentSource = 'live' | 'draft';

interface OptionRow extends DBOption {
  deleted?: boolean;
  question_rules: DBQuestionRule[] | null;
  costs: DBCost[] | null;
  budget_items: DBBudgetItem[] | null;
}

interface QuestionRow extends DBQuestion {
  options: OptionRow[] | null;
}

/**
 * Fetches all questions (with nested options, rules, costs, budget_items)
 * from Supabase. Pass `prefix` to filter by question index prefix, e.g. '1'
 * fetches '1.1', '1.1.1', etc.
 */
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

export async function fetchQuestionnaire(
  prefix?: string,
  source: ContentSource = 'live',
): Promise<QuestionWithOptions[]> {
  let query = source === 'draft'
    ? supabase.from('draft_questions').select(`
        *,
        options:draft_options (
          *,
          question_rules:draft_question_rules (*),
          costs:draft_costs (*),
          budget_items:draft_budget_items (*)
        )
      `).eq('deleted', false)
    : supabase.from('questions').select(`
        *,
        options (
          *,
          question_rules (*),
          costs (*),
          budget_items (*)
        )
      `);

  if (prefix) {
    query = query.or(`index.eq.${prefix},index.like.${prefix}.%`);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  if (!data) return [];

  return (data as QuestionRow[]).map(q => ({
    ...q,
    options: (q.options ?? [])
      .filter(o => !o.deleted)
      .sort((a, b) => a.order_index - b.order_index)
      .map(o => ({
        ...o,
        rules: o.question_rules ?? [],
        costs: o.costs ?? [],
        budgetItem: (o.budget_items ?? [])[0] ?? null,
      } satisfies OptionWithDetails)),
  } satisfies QuestionWithOptions)).sort((a, b) => compareIndex(a.index, b.index));
}
