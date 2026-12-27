import { t, tc } from '../i18n';
import type { ProjectDivision } from '../types';

export const MAX_PROJECT_NAME = 60;

type Labelled = Pick<ProjectDivision, 'label'>[];

const autoProjectName = (divisions: Labelled): string =>
  divisions.length === 1 ? t('Orçamento {{label}}', { label: tc(divisions[0].label) }) : t('Obra completa');

export const projectName = (project: { name?: string; divisions: Labelled }): string =>
  project.name || autoProjectName(project.divisions);

/** Nome a guardar: o automático fica sempre em português, seja qual for o idioma do site. */
export const storedProjectName = (project: { name?: string; divisions: Labelled }): string =>
  project.name || (project.divisions.length === 1 ? `Orçamento ${project.divisions[0].label}` : 'Obra completa');

/** Nome escolhido pelo cliente, ou undefined se o guardado for um nome automático. */
export const customProjectName = (saved: string, divisions: Labelled): string | undefined => {
  const isAuto = saved === autoProjectName(divisions)
    || /^Obra completa( · \d+ divisões)?$/i.test(saved)
    || divisions.some(d => saved === `Orçamento ${d.label}`);
  return isAuto ? undefined : saved;
};

export const fileSlug = (title: string): string =>
  title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
