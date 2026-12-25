import type { Budget, BudgetItem, BudgetOverrides, ItemOverride } from '../types';

/** Decomposição material/mão de obra/indiretos por unidade — quando o item não
 *  traz o split explícito, cai no `category`. */
export function resolveSplit(item: BudgetItem): { material: number; labor: number; overhead: number } {
  const hasSplit = item.materialCost != null || item.laborCost != null || item.overheadCost != null;
  if (hasSplit) return { material: item.materialCost ?? 0, labor: item.laborCost ?? 0, overhead: item.overheadCost ?? 0 };
  return item.category === 'material'
    ? { material: item.unitPrice, labor: 0, overhead: 0 }
    : { material: 0, labor: item.unitPrice, overhead: 0 };
}

export function applyItemOverride(item: BudgetItem, override: ItemOverride): BudgetItem {
  const next = { ...item };
  if (override.quantity != null) next.quantity = override.quantity;
  if (override.materialCost != null) {
    const { labor, overhead } = resolveSplit(item);
    next.materialCost = override.materialCost;
    next.laborCost = labor;
    next.overheadCost = overhead;
    next.unitPrice = override.materialCost + labor + overhead;
  }
  next.totalPrice = next.quantity * next.unitPrice;
  return next;
}

/** Reaplica as edições gravadas sobre o orçamento recalculado a partir das respostas. */
export function applyOverrides(budget: Budget, overrides: BudgetOverrides): Budget {
  if (Object.keys(overrides).length === 0) return budget;
  const sections = budget.sections.map(s => ({
    ...s,
    items: s.items.map(it => (overrides[it.id] ? applyItemOverride(it, overrides[it.id]) : it)),
  }));
  const totalPrice = sections.flatMap(s => s.items).reduce((sum, it) => sum + it.totalPrice, 0);
  return { ...budget, sections, totalPrice };
}
