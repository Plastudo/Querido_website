import type { BudgetSection } from '../types';

export const sectionTotal = (s: BudgetSection) => s.items.reduce((t, it) => t + it.unitPrice * it.quantity, 0);
export const sectionsTotal = (sections: BudgetSection[]) => sections.reduce((t, s) => t + sectionTotal(s), 0);
