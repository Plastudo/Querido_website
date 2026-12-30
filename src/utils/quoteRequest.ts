import type { ProjectDivision } from '../types';
import type { QuoteContent, QuoteContext, QuoteDivision, QuoteLink, QuoteRequest } from '../types/quoteRequest';
import { dateLocale, t, tc } from '../i18n';

export const YES_NO = [{ value: 'yes', label: 'Sim' }, { value: 'no', label: 'Não' }] as const;

export const MATERIALS = [
  { value: 'contractor', label: 'O empreiteiro' },
  { value: 'client', label: 'O cliente' },
  { value: 'discuss', label: 'A combinar' },
] as const;

const monthLabel = (month: string) =>
  new Date(`${month}-01T12:00:00`).toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' });

const DATES: Record<string, string> = { asap: 'Assim que possível', flexible: 'Ainda sem data' };
const FLOORS: Record<string, string> = { house: 'Moradia', basement: 'Cave', '0': 'Rés do chão' };
const TOP_FLOOR = 25;

/** Os pedidos antigos têm texto livre, que se mostra tal como foi escrito. */
export const dateLabel = (value: string) =>
  DATES[value] ? t(DATES[value]) : /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? monthLabel(value) : value;

export const floorLabel = (value: string) =>
  FLOORS[value] ? t(FLOORS[value]) : /^\d{1,2}$/.test(value) ? t('{{n}}.º andar', { n: value }) : value;

/** "Assim que possível" e os próximos 12 meses, a começar neste */
export function dateOptions(): string[] {
  const today = new Date();
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() + i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  return ['asap', ...months, 'flexible'];
}

export const floorOptions = (): string[] =>
  ['house', 'basement', '0', ...Array.from({ length: TOP_FLOOR }, (_, i) => String(i + 1))];

export const MEASURES_NOTICE = 'As medidas foram indicadas pelo cliente e devem ser validadas em visita.';

export const REPLY_ITEMS = [
  'Preço por linha, sem IVA',
  'Taxa de IVA',
  'Prazo de execução',
  'Validade da proposta',
  'O que fica de fora do preço',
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
    { label: t('Data pretendida'), value: context.date && dateLabel(context.date) },
    { label: t('Andar'), value: context.floor && floorLabel(context.floor) },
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

/** Passou uma semana sem resposta */
export const needsReminder = (link: QuoteLink) =>
  ['created', 'opened'].includes(linkStatus(link)) && Date.now() - new Date(link.created_at).getTime() > 7 * 24 * 3600_000;

/** Empreiteiros a quem se pediu numa versão anterior e que ainda não têm link da mais recente */
export function linksToRenew([latest, ...older]: QuoteRequest[]): QuoteLink[] {
  const last = new Map<string, QuoteLink>();
  for (const link of older.flatMap(r => r.links)) if (!last.has(link.thread_id)) last.set(link.thread_id, link);
  return [...last.values()].filter(l => !l.disabled_at && !latest.links.some(n => n.thread_id === l.thread_id));
}

export const quoteLinkUrl = (token: string) => `${window.location.origin}/pedido/${token}`;

/** A mensagem e as ligações que abrem cada aplicação com ela já escrita */
export type ShareReason = 'new' | 'update' | 'reminder';

const MESSAGES: Record<ShareReason, string> = {
  new: 'Olá! Estou a pedir orçamentos para "{{title}}". Pode ver os trabalhos e responder com os seus preços aqui, sem criar conta, até {{date}}: {{url}}',
  update: 'Olá! Atualizei o pedido de orçamento "{{title}}". Pode ver a versão nova e responder com os seus preços aqui, até {{date}}: {{url}}',
  reminder: 'Olá! Pedi-lhe há dias um orçamento para "{{title}}". Ainda pode ver os trabalhos e responder com os seus preços aqui, até {{date}}: {{url}}',
};

export function shareTargets(link: Pick<QuoteLink, 'token' | 'expires_at'>, title: string, reason: ShareReason) {
  const message = t(MESSAGES[reason], {
    title, date: longDate(link.expires_at), url: quoteLinkUrl(link.token),
  });
  const text = encodeURIComponent(message);
  return {
    message,
    whatsapp: `https://wa.me/?text=${text}`,
    email: `mailto:?subject=${encodeURIComponent(`${t('Pedido de orçamento')}: ${title}`)}&body=${text}`,
  };
}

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
