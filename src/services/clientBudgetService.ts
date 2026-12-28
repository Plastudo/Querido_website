import { supabase } from '../lib/supabase';
import type { BudgetOverrides, BudgetSection, ProjectDivision, Region, SavedDivision } from '../types';
import type { ClientBudget, ClientBudgetWithDivisions } from '../types/questionnaire';
import { sectionsTotal } from '../utils/budgetTotal';
import { t } from '../i18n';

export interface DivisionToSave {
  workType: string; // corresponds to divisions.prefix
  answers: Record<string, string | number>;
  overrides: BudgetOverrides;
  snapshot: SavedDivision;
}

export const toDivisionsToSave = (divisions: ProjectDivision[]): DivisionToSave[] =>
  divisions.map(d => ({
    workType: d.workType,
    answers: d.answers ?? {},
    overrides: d.overrides ?? {},
    snapshot: { label: d.label, budget: d.budget },
  }));

export interface ClientBudgetSummary extends ClientBudget {
  divisions: { label: string; icon?: string }[];
  /** null se alguma divisão ainda não tiver os preços guardados */
  total: number | null;
}

interface DivisionSummaryRow {
  label: string | null;
  sections: BudgetSection[] | null;
  divisions: { label: string; icon_type: string } | null;
}

// ── Internal helpers ──────────────────────────────────────────────────────────

async function resolveDivisionIds(prefixes: string[]): Promise<Record<string, number>> {
  if (prefixes.length === 0) return {};
  const { data, error } = await supabase
    .from('divisions')
    .select('id, prefix')
    .in('prefix', prefixes);
  if (error) throw new Error(error.message);
  return Object.fromEntries((data ?? []).map(d => [d.prefix, d.id]));
}

// ── Public API ────────────────────────────────────────────────────────────────

export async function fetchClientBudgets(): Promise<ClientBudgetSummary[]> {
  const { data, error } = await supabase
    .from('client_budgets')
    .select(`
      *,
      client_budget_divisions (
        label:snapshot->>label,
        sections:snapshot->budget->sections,
        divisions ( label, icon_type )
      )
    `)
    .order('updated_at', { ascending: false });

  if (error) throw new Error(error.message);

  return (data ?? []).map(b => {
    const rows: DivisionSummaryRow[] = b.client_budget_divisions ?? [];
    return {
      id: b.id,
      user_id: b.user_id,
      name: b.name,
      region: b.region,
      target_budget: b.target_budget ?? null,
      created_at: b.created_at,
      updated_at: b.updated_at,
      divisions: rows
        .map(d => ({ label: d.label ?? d.divisions?.label ?? '', icon: d.divisions?.icon_type }))
        .filter(d => d.label),
      total: rows.length > 0 && rows.every(d => d.sections)
        ? rows.reduce((sum, d) => sum + sectionsTotal(d.sections ?? []), 0)
        : null,
    };
  });
}

export async function createClientBudget(
  name: string,
  region: Region,
  divisions: DivisionToSave[],
  targetBudget?: number | null,
): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error(t('Utilizador não autenticado.'));

  const prefixes = divisions.map(d => d.workType).filter(Boolean);
  const idMap = await resolveDivisionIds(prefixes);

  const { data: budget, error: budgetErr } = await supabase
    .from('client_budgets')
    .insert({ name, region, user_id: user.id, target_budget: targetBudget ?? null })
    .select('id')
    .single();
  if (budgetErr) throw new Error(budgetErr.message);

  const divRows = divisions
    .filter(d => d.workType && idMap[d.workType] !== undefined)
    .map(d => ({
      budget_id:   budget.id,
      division_id: idMap[d.workType],
      answers:     d.answers,
      overrides:   d.overrides,
      snapshot:    d.snapshot,
    }));

  if (divRows.length > 0) {
    const { error: divErr } = await supabase
      .from('client_budget_divisions')
      .insert(divRows);
    if (divErr) throw new Error(divErr.message);
  }

  return budget.id;
}

export async function updateClientBudget(
  budgetId: string,
  name: string,
  divisions: DivisionToSave[],
  targetBudget?: number | null,
): Promise<void> {
  const prefixes = divisions.map(d => d.workType).filter(Boolean);
  const idMap = await resolveDivisionIds(prefixes);

  const divRows = divisions
    .filter(d => d.workType && idMap[d.workType] !== undefined)
    .map(d => ({
      budget_id:   budgetId,
      division_id: idMap[d.workType],
      answers:     d.answers,
      overrides:   d.overrides,
      snapshot:    d.snapshot,
      saved_at:    new Date().toISOString(),
    }));

  if (divRows.length > 0) {
    const { error } = await supabase
      .from('client_budget_divisions')
      .upsert(divRows, { onConflict: 'budget_id,division_id' });
    if (error) throw new Error(error.message);
  }

  await updateBudgetName(budgetId, name);
  if (targetBudget !== undefined) {
    await updateBudgetTarget(budgetId, targetBudget);
  }
}

export async function updateBudgetName(budgetId: string, name: string): Promise<void> {
  const { error } = await supabase
    .from('client_budgets')
    .update({ name })
    .eq('id', budgetId);
  if (error) throw new Error(error.message);
}

/** Standalone update of just the client's target budget — used to autosave the
 *  budget-alvo field independently of the (manually-saved) division items. */
export async function updateBudgetTarget(
  budgetId: string,
  targetBudget: number | null,
): Promise<void> {
  const { error } = await supabase
    .from('client_budgets')
    .update({ target_budget: targetBudget })
    .eq('id', budgetId);
  if (error) throw new Error(error.message);
}

/** Congela uma divisão guardada antes de existir `snapshot`. */
export async function freezeDivision(id: string, snapshot: SavedDivision): Promise<void> {
  const { error } = await supabase
    .from('client_budget_divisions').update({ snapshot }).eq('id', id).is('snapshot', null);
  if (error) console.error('Falha ao fixar o orçamento guardado:', error.message);
}

export async function deleteClientBudget(id: string): Promise<void> {
  const { error } = await supabase
    .from('client_budgets')
    .delete()
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function fetchBudgetWithDivisions(
  budgetId: string,
): Promise<ClientBudgetWithDivisions | null> {
  const { data, error } = await supabase
    .from('client_budgets')
    .select(`
      *,
      client_budget_divisions (
        *,
        divisions ( prefix, label )
      )
    `)
    .eq('id', budgetId)
    .single();

  if (error) return null;
  return data as ClientBudgetWithDivisions;
}
