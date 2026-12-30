import type { QuoteContent, QuoteDivision, QuoteItem, QuoteResponseContent, QuoteResponseInput } from '../types/quoteRequest';
import { parseAmount, qtyFmt } from './numbers';

/** Linha por preencher: ou se escreve o preço por unidade, ou o total. */
export interface LineDraft {
  basis: 'unit' | 'total';
  value: string;
  excluded?: boolean;
  quantity?: string;
  note?: string;
}

/** O que está escrito no formulário, tal como foi escrito. É também o rascunho guardado. */
export interface ResponseDraft {
  mode: 'lines' | 'global' | 'pdf' | null;
  scope: 'divisions' | 'total';
  lines: Record<string, LineDraft>;
  extras: { divisionId?: string; name: string; total: string }[];
  divisions: Record<string, string>;
  total: string;
  vat: 'excluded' | 'included' | 'unknown' | null;
  rate: '6' | '23' | 'other' | 'unknown' | null;
  otherRate: string;
  name: string;
  contact: string;
  duration: string;
  start: string;
  validity: string;
  notes: string;
}

export const emptyDraft = (name = ''): ResponseDraft => ({
  mode: null, scope: 'divisions', lines: {}, extras: [], divisions: {}, total: '',
  vat: null, rate: null, otherRate: '',
  name, contact: '', duration: '', start: '', validity: '', notes: '',
});

/** Duas casas decimais, como o servidor guarda */
const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const euros = (n: number) =>
  `${n.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }).replace(/\u202f/g, '\u00a0')}\u00a0€`;
const typed = (n: number) => String(cents(n)).replace('.', ',');

export const requestItems = (content: Pick<QuoteContent, 'divisions'>): QuoteItem[] =>
  content.divisions.flatMap(d => d.sections.flatMap(s => s.items));

export const lineQuantity = (item: QuoteItem, line?: LineDraft) => {
  const own = line?.quantity ? parseAmount(line.quantity) : null;
  return own === null ? item.quantity : cents(own);
};

export function lineTotal(item: QuoteItem, line?: LineDraft): number | null {
  if (!line || line.excluded) return null;
  const value = parseAmount(line.value);
  if (value === null) return null;
  return cents(line.basis === 'unit' ? cents(value) * lineQuantity(item, line) : value);
}

/** O outro valor da linha, calculado a partir do que foi escrito */
export function linePair(item: QuoteItem, line?: LineDraft): { unit: string; total: string } {
  if (!line) return { unit: '', total: '' };
  const total = lineTotal(item, line);
  const quantity = lineQuantity(item, line);
  return line.basis === 'unit'
    ? { unit: line.value, total: total === null ? '' : typed(total) }
    : { unit: total === null || !quantity ? '' : typed(total / quantity), total: line.value };
}

export const draftRate = (d: Pick<ResponseDraft, 'rate' | 'otherRate'>): number | null =>
  d.rate === 'other' ? parseAmount(d.otherRate) : d.rate === '6' || d.rate === '23' ? Number(d.rate) : null;

export function draftTotal(d: ResponseDraft, content: QuoteContent): number {
  const sum = (values: (number | null)[]) => values.reduce<number>((acc, v) => acc + (v ?? 0), 0);
  if (d.mode === 'lines') {
    return cents(sum(requestItems(content).map(i => lineTotal(i, d.lines[i.id]))) + sum(d.extras.map(e => parseAmount(e.total))));
  }
  if (d.mode === 'global' && d.scope === 'divisions' && content.divisions.length > 1) {
    return cents(sum(content.divisions.map(div => parseAmount(d.divisions[div.id] ?? ''))));
  }
  return d.mode ? parseAmount(d.total) ?? 0 : 0;
}

export interface DraftError { field: string; message: string }

const MAX_SINGLE_PAGE_ITEMS = 8;

/** Uma página por divisão só compensa quando a lista é comprida. */
export const hasDivisionPages = (d: ResponseDraft, content: QuoteContent) =>
  d.mode === 'lines' && content.divisions.length > 1 && requestItems(content).length > MAX_SINGLE_PAGE_ITEMS;

/** A página onde se corrige um erro: a da divisão ou, no fim, a das condições */
export function errorPage(field: string, d: ResponseDraft, content: QuoteContent): number {
  if (field === 'prices') return 0;
  const [kind, ...rest] = field.split(':');
  const id = rest.join(':');
  const index = kind === 'extra'
    ? content.divisions.findIndex(div => div.id === d.extras[Number(id)]?.divisionId)
    : content.divisions.findIndex(div => div.sections.some(s => s.items.some(i => i.id === id)));
  return index < 0 ? content.divisions.length : index;
}

/** O cliente pode não saber o IVA; e, se já estiver incluído, a taxa não lhe faz falta. */
export function vatProblem(d: Pick<ResponseDraft, 'vat' | 'rate' | 'otherRate'>, canBeUnknown: boolean): { key: 'vat' | 'rate'; message: string } | null {
  if (!d.vat) return { key: 'vat', message: 'Indique se os preços incluem IVA.' };
  if (canBeUnknown && d.vat !== 'excluded') return null;
  if (!d.rate || (!canBeUnknown && d.rate === 'unknown')) return { key: 'rate', message: 'Escolha a taxa de IVA.' };
  const rate = draftRate(d);
  return d.rate === 'other' && (rate === null || rate > 30) ? { key: 'rate', message: 'Escreva a taxa de IVA, entre 0 e 30.' } : null;
}

export function draftErrors(d: ResponseDraft, content: QuoteContent, hasAttachment: boolean, canBeUnknown = false): DraftError[] {
  if (!d.mode) return [{ field: 'mode', message: 'Escolha como quer responder.' }];
  const errors: DraftError[] = [];
  const add = (field: string, message: string) => errors.push({ field, message });
  const invalid = (text: string | undefined) => !!text?.trim() && parseAmount(text) === null;

  if (d.mode === 'lines') {
    for (const item of requestItems(content)) {
      const line = d.lines[item.id];
      if (!line || line.excluded) continue;
      if (invalid(line.value)) add(`line:${item.id}`, 'Escreva um valor em euros, por exemplo 25,50.');
      if (line.quantity?.trim() && !parseAmount(line.quantity)) add(`quantity:${item.id}`, 'Escreva uma quantidade maior do que zero.');
    }
    d.extras.forEach((e, i) => {
      if (!e.name.trim() && !e.total.trim()) return;
      if (!e.name.trim() || parseAmount(e.total) === null) add(`extra:${i}`, 'Indique o trabalho e o preço, ou retire esta linha.');
    });
    if (errors.length === 0 && !requestItems(content).some(i => lineTotal(i, d.lines[i.id]) !== null)) {
      add('prices', 'Indique o preço de pelo menos uma linha.');
    }
  } else if (d.mode === 'global' && d.scope === 'divisions' && content.divisions.length > 1) {
    for (const div of content.divisions) {
      if (invalid(d.divisions[div.id])) add(`division:${div.id}`, 'Escreva um valor em euros, por exemplo 2500.');
    }
  } else if (invalid(d.total)) add('total', 'Escreva um valor em euros, por exemplo 2500.');
  if (errors.length === 0 && draftTotal(d, content) <= 0) {
    add(d.mode === 'lines' ? 'prices' : d.mode === 'global' && d.scope === 'divisions' && content.divisions.length > 1 ? 'divisions' : 'total', 'Indique o preço.');
  }
  if (d.mode === 'pdf' && !hasAttachment) add('attachment', 'Anexe o seu orçamento em PDF.');

  const vat = vatProblem(d, canBeUnknown);
  if (vat) add(vat.key, vat.message);

  if (!d.name.trim()) add('name', 'Indique o nome ou a empresa.');
  return errors;
}

export function toResponseInput(d: ResponseDraft, content: QuoteContent): QuoteResponseInput {
  const rate = d.vat === 'unknown' ? null : draftRate(d);
  const text = (value: string) => value.trim() || undefined;
  const base = {
    name: d.name.trim(), contact: text(d.contact),
    vatIncluded: d.vat === 'unknown' || !d.vat ? undefined : d.vat === 'included',
    vatRate: rate ?? undefined,
    duration: text(d.duration), start: text(d.start), validity: text(d.validity),
    notes: text(d.notes),
  };
  if (d.mode === 'lines') {
    return {
      ...base, mode: 'lines',
      items: requestItems(content).flatMap(item => {
        const line = d.lines[item.id];
        if (!line || lineTotal(item, line) === null) return [];
        const quantity = lineQuantity(item, line);
        return [{
          id: item.id,
          [line.basis === 'unit' ? 'unitPrice' : 'total']: cents(parseAmount(line.value)!),
          quantity: quantity === item.quantity ? undefined : quantity,
          note: text(line.note ?? ''),
        }];
      }),
      extras: d.extras.filter(e => e.name.trim()).map(e => ({ divisionId: e.divisionId, name: e.name.trim(), total: parseAmount(e.total)! })),
    };
  }
  if (d.mode === 'global' && d.scope === 'divisions' && content.divisions.length > 1) {
    return {
      ...base, mode: 'divisions',
      divisions: content.divisions.flatMap(div => {
        const total = parseAmount(d.divisions[div.id] ?? '');
        return total ? [{ id: div.id, total }] : [];
      }),
    };
  }
  return { ...base, mode: 'total', total: parseAmount(d.total)! };
}

/** O mesmo que o servidor devolverá, para o resumo antes de enviar */
export function toResponseContent(d: ResponseDraft, content: QuoteContent): QuoteResponseContent {
  const input = toResponseInput(d, content);
  const items = new Map(requestItems(content).map(i => [i.id, i]));
  return {
    ...input,
    items: input.items?.map(i => ({ ...i, total: lineTotal(items.get(i.id)!, d.lines[i.id])! })),
    total: draftTotal(d, content),
  };
}

/** Para corrigir uma resposta já enviada */
export function toDraft(r: QuoteResponseContent, content: QuoteContent, hasAttachment: boolean): ResponseDraft {
  const priced = new Map(r.items?.map(i => [i.id, i]));
  return {
    ...emptyDraft(r.name),
    mode: r.mode === 'lines' ? 'lines' : hasAttachment ? 'pdf' : 'global',
    scope: r.mode === 'total' ? 'total' : 'divisions',
    lines: r.mode !== 'lines' ? {} : Object.fromEntries(requestItems(content).map(({ id }) => {
      const i = priced.get(id);
      if (!i) return [id, { basis: 'unit', value: '', excluded: true }];
      return [id, {
        basis: i.unitPrice === undefined ? 'total' : 'unit',
        value: typed(i.unitPrice ?? i.total),
        quantity: i.quantity && typed(i.quantity),
        note: i.note,
      }];
    })),
    extras: r.extras?.map(e => ({ ...e, total: typed(e.total) })) ?? [],
    divisions: Object.fromEntries(r.divisions?.map(d => [d.id, typed(d.total)]) ?? []),
    total: r.mode === 'total' ? typed(r.total) : '',
    vat: r.vatIncluded === undefined ? 'unknown' : r.vatIncluded ? 'included' : 'excluded',
    ...rateDraft(r.vatRate),
    contact: r.contact ?? '', duration: r.duration ?? '', start: r.start ?? '',
    validity: r.validity ?? '', notes: r.notes ?? '',
  };
}

/** As alíneas e divisões que não estavam no pedido anterior ou mudaram de quantidade */
export function changedWork(before: QuoteDivision[], content: QuoteContent): { items: Set<string>; divisions: Set<string>; any: boolean } {
  const quantities = new Map(requestItems({ divisions: before }).map(i => [i.id, i.quantity]));
  const items = new Set(requestItems(content).filter(i => quantities.get(i.id) !== i.quantity).map(i => i.id));
  const size = (d?: QuoteDivision) => d?.sections.flatMap(s => s.items).length ?? 0;
  const divisions = new Set(content.divisions
    .filter(d => size(d) !== size(before.find(b => b.id === d.id)) || d.sections.some(s => s.items.some(i => items.has(i.id))))
    .map(d => d.id));
  return { items, divisions, any: divisions.size > 0 || before.length !== content.divisions.length };
}

/** Parte da proposta à versão anterior do pedido, sem os preços do que mudou */
export function renewedDraft(previous: { content: QuoteResponseContent; has_attachment: boolean; divisions: QuoteDivision[] }, content: QuoteContent): ResponseDraft {
  const draft = toDraft(previous.content, content, previous.has_attachment);
  const changed = changedWork(previous.divisions, content);
  const ids = new Set(content.divisions.map(d => d.id));
  return {
    ...draft,
    lines: Object.fromEntries(Object.entries(draft.lines).filter(([id]) => !changed.items.has(id))),
    divisions: Object.fromEntries(Object.entries(draft.divisions).filter(([id]) => ids.has(id) && !changed.divisions.has(id))),
    extras: draft.extras.filter(e => !e.divisionId || ids.has(e.divisionId)),
    total: changed.any ? '' : draft.total,
  };
}

export const rateDraft = (rate: number | null | undefined): Pick<ResponseDraft, 'rate' | 'otherRate'> =>
  rate === undefined || rate === null
    ? { rate: 'unknown', otherRate: '' }
    : rate === 6 || rate === 23
      ? { rate: rate === 6 ? '6' : '23', otherRate: '' }
      : { rate: 'other', otherRate: qtyFmt(rate) };

type Vat = { vatIncluded?: boolean | null; vatRate?: number | null };

/** Divide por isto para obter o valor sem IVA. */
export const vatDivisor = ({ vatIncluded, vatRate }: Vat) => (vatIncluded && vatRate ? 1 + vatRate / 100 : 1);

/** Multiplica por isto para obter o valor com IVA; é por aí que o cliente compara. */
export const vatFactor = ({ vatIncluded, vatRate }: Vat) => (vatIncluded === false && vatRate ? 1 + vatRate / 100 : 1);

/** O que falta saber para ter o valor com IVA; vazio se já se sabe. */
export function vatText({ vatIncluded, vatRate }: Vat): string {
  if (vatIncluded === undefined || vatIncluded === null) return 'IVA por confirmar';
  return !vatIncluded && (vatRate === undefined || vatRate === null) ? 'Sem IVA, falta a taxa' : '';
}
