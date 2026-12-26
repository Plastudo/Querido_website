import type { LiveBudget } from '../types/questionnaire';
import type { Budget, BudgetItem, BudgetSection } from '../types';

export function liveBudgetToProjectBudget(live: LiveBudget): Budget {
  const sections: BudgetSection[] = live.categories.map(cat => ({
    title: cat.name,
    items: cat.items.map(item => {
      const perUnit = (total: number) =>
        Math.round((item.quantity > 0 ? total / item.quantity : total) * 100) / 100;
      return {
        id: String(item.optionId),
        // `category` stays a rough single-value fallback for consumers that only
        // read it (BudgetPanel, BudgetPreview colour-coding) — the real,
        // possibly-mixed split lives in material/labor/overheadCost below.
        category: item.laborCost > item.materialCost ? 'labor' as const : 'material' as const,
        name: item.description,
        unit: item.unit ?? 'vb',
        quantity: Math.round(item.quantity * 10) / 10,
        unitPrice: perUnit(item.totalCost),
        totalPrice: Math.round(item.totalCost * 100) / 100,
        editableFields: ['quantity', 'unitPrice'] as Array<'quantity' | 'unitPrice'>,
        materialCost: perUnit(item.materialCost),
        laborCost: perUnit(item.laborCost),
        overheadCost: perUnit(item.overheadCost),
      } satisfies BudgetItem;
    }),
  }));

  return {
    sections,
    totalPrice: Math.round(live.totals.grand * 100) / 100,
    breakdown: {
      material: Math.round(live.totals.material * 100) / 100,
      labor:    Math.round(live.totals.labor    * 100) / 100,
      overhead: Math.round(live.totals.overhead * 100) / 100,
    },
  };
}
