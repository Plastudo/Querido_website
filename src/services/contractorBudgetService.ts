import { supabase } from '../lib/supabase';
import type { ContractorBudgetWithItems } from '../types/questionnaire';
import { t } from '../i18n';

export interface ContractorItemInput {
  optionId: number; // options.id — same id BudgetItem.id already uses
  quantity: number | null;
  unitPrice: number | null;
  totalPrice: number;
}

// ── Public API ────────────────────────────────────────────────────────────────

export async function fetchContractorBudgets(
  budgetId: string,
): Promise<ContractorBudgetWithItems[]> {
  const { data, error } = await supabase
    .from('contractor_budgets')
    .select(`
      *,
      contractor_budget_items ( * )
    `)
    .eq('budget_id', budgetId)
    .order('created_at', { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as ContractorBudgetWithItems[];
}

export async function createContractorBudget(
  budgetId: string,
  divisionId: string,
  contractorName: string,
  items: ContractorItemInput[],
): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error(t('Utilizador não autenticado.'));

  const { data: division, error: divErr } = await supabase
    .from('client_budget_divisions')
    .select('division_id')
    .eq('id', divisionId)
    .single();
  if (divErr) throw new Error(divErr.message);

  const { data: contractorBudget, error: cbErr } = await supabase
    .from('contractor_budgets')
    .insert({
      budget_id: budgetId,
      client_budget_division_id: divisionId,
      division_id: division.division_id,
      user_id: user.id,
      contractor_name: contractorName,
    })
    .select('id')
    .single();
  if (cbErr) throw new Error(cbErr.message);

  const itemRows = items.map(it => ({
    contractor_budget_id: contractorBudget.id,
    option_id: it.optionId,
    quantity: it.quantity,
    unit_price: it.unitPrice,
    total_price: it.totalPrice,
  }));

  if (itemRows.length > 0) {
    const { error: itemsErr } = await supabase.from('contractor_budget_items').insert(itemRows);
    if (itemsErr) throw new Error(itemsErr.message);
  }

  return contractorBudget.id;
}

export async function updateContractorBudget(
  contractorBudgetId: string,
  contractorName: string,
  items: ContractorItemInput[],
): Promise<void> {
  const { error: nameErr } = await supabase
    .from('contractor_budgets')
    .update({ contractor_name: contractorName, updated_at: new Date().toISOString() })
    .eq('id', contractorBudgetId);
  if (nameErr) throw new Error(nameErr.message);

  // Replace all item rows — simpler and safer than diffing, since an alínea
  // left blank in the form means "this contractor didn't price it" (row removed).
  const { error: delErr } = await supabase
    .from('contractor_budget_items')
    .delete()
    .eq('contractor_budget_id', contractorBudgetId);
  if (delErr) throw new Error(delErr.message);

  const itemRows = items.map(it => ({
    contractor_budget_id: contractorBudgetId,
    option_id: it.optionId,
    quantity: it.quantity,
    unit_price: it.unitPrice,
    total_price: it.totalPrice,
  }));

  if (itemRows.length > 0) {
    const { error: itemsErr } = await supabase.from('contractor_budget_items').insert(itemRows);
    if (itemsErr) throw new Error(itemsErr.message);
  }
}

export async function deleteContractorBudget(id: string): Promise<void> {
  const { error } = await supabase.from('contractor_budgets').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
