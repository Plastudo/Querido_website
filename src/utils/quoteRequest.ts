import type { ProjectDivision } from '../types';
import type { QuoteContent, QuoteContext, QuoteDivision, QuoteLink } from '../types/quoteRequest';
import { dateLocale, t, tc } from '../i18n';

export const YES_NO = [{ value: 'yes', label: 'Sim' }, { value: 'no', label: 'Não' }] as const;

export const MATERIALS = [
  { value: 'contractor', label: 'O empreiteiro' },
  { value: 'client', label: 'O cliente' },
  { value: 'discuss', label: 'A combinar' },
] as const;

export const MEASURES_NOTICE = 'As medidas foram indicadas pelo cliente e devem ser validadas em visita.';

export const REPLY_ITEMS = [
  'Preço por linha, sem IVA',
  'Taxa de IVA',
  'Prazo de execução',
  'Validade da proposta',
  'O que não está incluído',
];

export const divisionTitle = (d: QuoteDivision): string =>
  d.name ?? (d.number ? `${tc(d.label)} ${d.number}` : tc(d.label));

export const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric' });

export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' });

export const formatQuantity = (n: number) =>
  (n % 1 === 0 ? String(n) : n.toFixed(2)).replace('.', ',');

export function contextRows(context: QuoteContext): { label: string; value: string }[] {
  const option = (options: readonly { value: string; label: string }[], value?: string) => {
    const found = options.find(o => o.value === value);
    return found && t(found.label);
  };
  return [
    { label: t('Nome'), value: context.name },
    { label: t('Contacto'), value: context.contact },
    { label: t('Morada'), value: context.address },
    { label: t('Zona'), value: context.zone },
    { label: t('Data pretendida'), value: context.date },
    { label: t('Andar'), value: context.floor },
    { label: t('Elevador'), value: option(YES_NO, context.elevator) },
    { label: t('Casa habitada durante a obra'), value: option(YES_NO, context.occupied) },
    { label: t('Quem compra os materiais'), value: option(MATERIALS, context.materials) },
    { label: t('Notas'), value: context.notes },
  ].filter((row): row is { label: string; value: string } => !!row.value);
}

/** Divisões com as alíneas numeradas: 1.1, 1.2, 2.1… */
export const numberedDivisions = (content: Pick<QuoteContent, 'divisions'>) =>
  content.divisions.map((division, i) => {
    let count = 0;
    return {
      id: division.id,
      title: divisionTitle(division),
      sections: division.sections.map(s => ({
        title: tc(s.title),
        items: s.items.map(item => ({ ...item, name: tc(item.name), ref: `${i + 1}.${++count}` })),
      })),
    };
  });

export type LinkStatus = 'answered' | 'disabled' | 'expired' | 'opened' | 'created';

export const linkStatus = (link: QuoteLink): LinkStatus => {
  if (link.responses.length > 0 && !link.disabled_at) return 'answered';
  if (link.disabled_at) return 'disabled';
  if (new Date(link.expires_at) <= new Date()) return 'expired';
  return link.opened_at ? 'opened' : 'created';
};

export const quoteLinkUrl = (token: string) => `${window.location.origin}/pedido/${token}`;

/** A obra que está no ecrã é a mesma que está gravada? */
export function matchesSaved(divisions: ProjectDivision[], saved: QuoteDivision[]): boolean {
  const onScreen = divisions
    .map(d => [d.id, d.name ?? '', d.budget.sections.flatMap(s => s.items)
      .filter(i => i.quantity > 0)
      .map(i => [`${d.id}:${i.id}`, i.quantity])] as const)
    .filter(([, , items]) => items.length > 0);
  const onServer = saved.map(d => [d.id, d.name ?? '', d.sections.flatMap(s => s.items).map(i => [i.id, i.quantity])]);
  return JSON.stringify(onScreen) === JSON.stringify(onServer);
}
