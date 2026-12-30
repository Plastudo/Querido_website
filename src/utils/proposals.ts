import type { ProjectDivision } from '../types';
import type { Attachment, ContractorBudgetWithItems } from '../types/questionnaire';
import { t } from '../i18n';
import { vatFactor, vatText } from './vat';

/** Uma proposta na comparação. Os valores são com IVA, exceto se `vatMissing` disser o que falta. */
export interface ContractorProposal {
  id: string;
  /** Vazio quando a proposta é para a obra */
  divisionId?: string;
  /** Id da proposta para a obra de que esta divisão faz parte */
  partOf?: string;
  contractorName: string;
  total: number;
  /** Valor por alínea (BudgetItem.id → €); sem entrada = não inclui. Vazio num preço global */
  itemTotals?: Record<string, number>;
  /** Tem preço para todas as alíneas: só assim se compara com as outras */
  isComplete: boolean;
  /** Falta informação do IVA: o total é o que foi escrito e não se compara */
  vatMissing?: string;
  notes: string[];
  attachment?: Attachment;
}

const activeItems = (d: ProjectDivision) => d.budget.sections.flatMap(s => s.items).filter(i => i.quantity > 0);
const add = (values: number[]) => values.reduce((a, b) => a + b, 0);

function missingNote(divisions: ProjectDivision[], totalsOf: (division: ProjectDivision) => Record<string, number>): string[] {
  const items = divisions.flatMap(d => activeItems(d).map(i => totalsOf(d)[i.id]));
  const priced = items.filter(total => total !== undefined).length;
  return priced < items.length ? [t('Só tem preço em {{n}} de {{total}} alíneas', { n: priced, total: items.length })] : [];
}

function toProposals(cb: ContractorBudgetWithItems, divisions: ProjectDivision[]): ContractorProposal[] {
  const vat = { vatIncluded: cb.vat_included, vatRate: cb.vat_rate };
  const factor = vatFactor(vat);
  const vatMissing = vatText(vat) || undefined;
  const isWhole = !cb.client_budget_division_id;
  const covered = isWhole ? divisions : divisions.filter(d => d.id === cb.client_budget_division_id);
  if (covered.length === 0) return [];
  const base = {
    id: cb.id,
    contractorName: cb.contractor_name,
    attachment: cb.attachment_path ? { path: cb.attachment_path, name: cb.attachment_name ?? '' } : undefined,
    vatMissing,
  };

  if (cb.total_price != null) {
    return [{
      ...base,
      divisionId: cb.client_budget_division_id ?? undefined,
      total: cb.total_price * factor,
      isComplete: !vatMissing,
      notes: [isWhole ? t('Preço único para a obra') : t('Preço global')],
    }];
  }

  const parts = covered.flatMap((division): ContractorProposal[] => {
    const items = cb.contractor_budget_items.filter(it => (it.client_budget_division_id ?? cb.client_budget_division_id) === division.id);
    if (items.length === 0) return [];
    const itemTotals = Object.fromEntries(items.map(it => [String(it.option_id), it.total_price * factor]));
    const missing = missingNote([division], () => itemTotals);
    return [{
      ...base,
      ...(isWhole && { id: `${cb.id}:${division.id}`, partOf: cb.id }),
      divisionId: division.id,
      itemTotals,
      total: add(Object.values(itemTotals)),
      isComplete: missing.length === 0 && !vatMissing,
      notes: missing,
    }];
  });
  if (!isWhole) return parts;

  const missing = missingNote(covered, d => parts.find(p => p.divisionId === d.id)?.itemTotals ?? {});
  return [{
    ...base,
    total: add(parts.map(p => p.total)),
    isComplete: missing.length === 0 && !vatMissing,
    notes: missing,
  }, ...parts];
}

/** Quantas propostas são: uma proposta para a obra conta uma vez. */
export const countProposals = (proposals: ContractorProposal[]) => proposals.filter(p => !p.partOf).length;

export const buildProposals = (divisions: ProjectDivision[], budgets: ContractorBudgetWithItems[]): ContractorProposal[] =>
  budgets.flatMap(cb => toProposals(cb, divisions));
