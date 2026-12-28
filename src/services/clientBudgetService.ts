import { supabase } from '../lib/supabase';
import type { BudgetOverrides, BudgetSection, ProjectDivision, Region, SavedDivision } from '../types';
import type { ClientBudget, ClientBudgetWithDivisions } from '../types/questionnaire';
import { sectionsTotal } from '../utils/budgetTotal';
import { t, tc } from '../i18n';

export interface DivisionToSave {
  id: string;
  workType: string; // corresponds to divisions.prefix
  answers: Record<string, string | number>;
  overrides: BudgetOverrides;
  snapshot: SavedDivision;
}

export const toDivisionsToSave = (divisions: ProjectDivision[]): DivisionToSave[] =>
  divisions.map(d => ({
    id: d.id,
    workType: d.workType,
    answers: d.answers ?? {},
    overrides: d.overrides ?? {},
    snapshot: { label: d.label, ...(d.name && { name: d.name }), budget: d.budget },
  }));

export interface ClientBudgetSummary extends ClientBudget {
  divisions: { label: string; name?: string; icon?: string }[];
  /** null se alguma divisão ainda não tiver os preços guardados */
  total: number | null;
}

interface DivisionSummaryRow {
  label: string | null;
  name: string | null;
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

async function toRows(budgetId: string, divisions: DivisionToSave[]) {
  const idMap = await resolveDivisionIds([...new Set(divisions.map(d => d.workType))]);
  return divisions.map((d, position) => {
    if (idMap[d.workType] === undefined) {
      throw new Error(t('A divisão "{{label}}" já não está disponível. Nada foi guardado.', { label: tc(d.snapshot.label) }));
    }
    return {
      id:          d.id,
      budget_id:   budgetId,
      division_id: idMap[d.workType],
      position,
      answers:     d.answers,
      overrides:   d.overrides,
      snapshot:    d.snapshot,
      saved_at:    new Date().toISOString(),
    };
  });
}

// ── Public API ────────────────────────────────────────────────────────────────

export async function fetchClientBudgets(): Promise<ClientBudgetSummary[]> {
  const { data, error } = await supabase
    .from('client_budgets')
    .select(`
      *,
      client_budget_divisions (
        label:snapshot->>label,
        name:snapshot->>name,
        sections:snapshot->budget->sections,
        divisions ( label, icon_type )
      )
    `)
    .order('updated_at', { ascending: false })
    .order('position', { referencedTable: 'client_budget_divisions' });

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
        .map(d => ({ label: d.label ?? d.divisions?.label ?? '', name: d.name ?? undefined, icon: d.divisions?.icon_type }))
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

  const { data: budget, error: budgetErr } = await supabase
    .from('client_budgets')
    .insert({ name, region, user_id: user.id, target_budget: targetBudget ?? null })
    .select('id')
    .single();
  if (budgetErr) throw new Error(budgetErr.message);

  try {
    const { error } = await supabase
      .from('client_budget_divisions')
      .insert(await toRows(budget.id, divisions));
    if (error) throw new Error(error.message);
  } catch (e) {
    await deleteClientBudget(budget.id).catch(() => {});
    throw e;
  }

  return budget.id;
}

export async function updateClientBudget(
  budgetId: string,
  name: string,
  divisions: DivisionToSave[],
  targetBudget?: number | null,
): Promise<void> {
  const { error } = await supabase
    .from('client_budget_divisions')
    .upsert(await toRows(budgetId, divisions));
  if (error) throw new Error(error.message);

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
    .order('position', { referencedTable: 'client_budget_divisions' })
    .single();

  if (error) return null;
  return data as ClientBudgetWithDivisions;
}
