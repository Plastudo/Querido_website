import type { Project, ProjectDivision } from '../types';

export const MAX_PROJECT_NAME = 60;

type Labelled = Pick<ProjectDivision, 'label'>[];

export const autoProjectName = (divisions: Labelled): string =>
  divisions.length === 1 ? `Orçamento ${divisions[0].label}` : 'Obra completa';

export const projectName = (project: Pick<Project, 'name' | 'divisions'>): string =>
  project.name || autoProjectName(project.divisions);

/** Nome escolhido pelo cliente, ou undefined se o guardado for um nome automático. */
export const customProjectName = (saved: string, divisions: Labelled): string | undefined => {
  const isAuto = /^Obra completa( · \d+ divisões)?$/i.test(saved)
    || divisions.some(d => saved === `Orçamento ${d.label}`);
  return isAuto ? undefined : saved;
};

export const fileSlug = (title: string): string =>
  title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
