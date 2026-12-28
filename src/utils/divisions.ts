import { tc } from '../i18n';
import type { Project, ProjectDivision } from '../types';

/** Para o nome não deformar o cartão da divisão, sobretudo em telemóvel. */
export const MAX_DIVISION_NAME = 24;

/** Nomes a mostrar. As divisões repetidas são numeradas pela ordem na obra: "Casa de banho 1", "Casa de banho 2". */
export function divisionNames(divisions: Pick<ProjectDivision, 'label' | 'name'>[]): string[] {
  return divisions.map((d, i) => {
    if (d.name) return d.name;
    const isRepeated = divisions.filter(x => x.label === d.label).length > 1;
    if (!isRepeated) return tc(d.label);
    return `${tc(d.label)} ${divisions.slice(0, i + 1).filter(x => x.label === d.label).length}`;
  });
}

/** As alíneas repetem-se em divisões do mesmo tipo: só são únicas com a divisão. */
export const itemKey = (divisionId: string, itemId: string) => `${divisionId}:${itemId}`;

export const withNewIds = (divisions: ProjectDivision[]): ProjectDivision[] =>
  divisions.map(d => ({ ...d, id: crypto.randomUUID() }));

/**
 * A obra em curso, guardada no histórico do browser. As obras que lá ficaram antes de
 * cada divisão ter id recebem um; se já estavam na conta, são carregadas de novo de lá.
 */
export function navigationProject(state: unknown): { project?: Project; savedBudgetId?: string } {
  const { project, savedBudgetId } = (state ?? {}) as { project?: Project; savedBudgetId?: string };
  if (project?.divisions.some(d => !d.id)) {
    if (savedBudgetId) return { savedBudgetId };
    project.divisions.forEach(d => { d.id ??= crypto.randomUUID(); });
  }
  return { project, savedBudgetId };
}
