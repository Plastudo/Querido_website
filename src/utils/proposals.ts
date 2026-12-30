import type { ProjectDivision } from '../types';
import type { ContractorBudgetWithItems } from '../types/questionnaire';
import type { QuoteAttachment, QuoteDivision, QuoteResponse } from '../types/quoteRequest';
import { dateLocale, t } from '../i18n';
import { sectionsTotal } from './budgetTotal';
import { formatQuantity } from './quoteRequest';
import { unitLabel } from './units';
import { vatFactor, vatText } from './quoteResponse';

/** Uma proposta na comparação. Os valores são com IVA, exceto se `vatMissing` disser o que falta. */
export interface ContractorProposal {
  id: string;
  /** Vazio quando a proposta é para a obra ou para várias divisões */
  divisionId?: string;
  /** Id da proposta para a obra de que esta divisão faz parte */
  partOf?: string;
  contractorName: string;
  total: number;
  /** Valor por alínea (BudgetItem.id → €); sem entrada = não inclui. Vazio num preço global */
  itemTotals?: Record<string, number>;
  /** Alíneas que o empreiteiro acrescentou, já somadas no total e sem valor simulado */
  extras: { name: string; total: number }[];
  /** Nas partes de uma proposta para a obra: o que a proposta cobra à parte das divisões */
  generalTotal?: number;
  /** Observações do empreiteiro; numa proposta para a obra, só vão na proposta e não em cada parte */
  comment?: string;
  /** BudgetItem.id → quantidade diferente da pedida e o motivo */
  itemNotes?: Record<string, string>;
  /** Cobre exatamente a divisão: só assim entra na "Melhor combinação" */
  isComplete: boolean;
  /** Falta informação do IVA: o total é o que foi escrito e não se compara */
  vatMissing?: string;
  /** Estimativa das mesmas divisões, para comparar */
  baseline: number;
  meta: string;
  notes: string[];
  attachment?: QuoteAttachment;
  /** As versões da resposta, da mais recente para a mais antiga; vazio se foi inserida à mão */
  responses?: QuoteResponse[];
}

const activeItems = (d: ProjectDivision) => d.budget.sections.flatMap(s => s.items).filter(i => i.quantity > 0);
const divisionTotal = (d: ProjectDivision) => sectionsTotal(d.budget.sections);
const day = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' });
const add = (values: number[]) => values.reduce((a, b) => a + b, 0);

const sameWork = (current: ProjectDivision, asked: QuoteDivision) => {
  const key = (items: { id: string; quantity: number }[]) => JSON.stringify(items.map(i => [i.id, i.quantity]).sort());
  return key(activeItems(current).map(i => ({ id: `${current.id}:${i.id}`, quantity: i.quantity })))
    === key(asked.sections.flatMap(s => s.items));
};

function missingNote(divisions: ProjectDivision[], totalsOf: (division: ProjectDivision) => Record<string, number>): string[] {
  const items = divisions.flatMap(d => activeItems(d).map(i => totalsOf(d)[i.id]));
  const priced = items.filter(total => total !== undefined).length;
  return priced < items.length ? [t('Só tem preço em {{n}} de {{total}} alíneas', { n: priced, total: items.length })] : [];
}

function fromManual(cb: ContractorBudgetWithItems, divisions: ProjectDivision[]): ContractorProposal[] {
  const factor = vatFactor({ vatIncluded: cb.vat_included, vatRate: cb.vat_rate });
  const vat = vatText({ vatIncluded: cb.vat_included, vatRate: cb.vat_rate });
  const vatMissing = vat || undefined;
  const isWhole = !cb.client_budget_division_id;
  const covered = isWhole ? divisions : divisions.filter(d => d.id === cb.client_budget_division_id);
  if (covered.length === 0) return [];
  const base = {
    id: cb.id,
    contractorName: cb.contractor_name,
    extras: [],
    attachment: cb.attachment_path ? { path: cb.attachment_path, name: cb.attachment_name ?? '' } : undefined,
    meta: `${t('recebido')} ${day(cb.created_at)}`,
    baseline: add(covered.map(divisionTotal)),
    vatMissing,
  };

  if (cb.total_price != null) {
    return [{
      ...base,
      divisionId: cb.client_budget_division_id ?? undefined,
      total: cb.total_price * factor,
      isComplete: !vat,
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
      baseline: divisionTotal(division),
      isComplete: missing.length === 0 && !vat,
      notes: missing,
    }];
  });
  if (!isWhole) return parts;

  const missing = missingNote(covered, d => parts.find(p => p.divisionId === d.id)?.itemTotals ?? {});
  return [{
    ...base,
    total: add(parts.map(p => p.total)),
    isComplete: missing.length === 0 && !vat,
    notes: missing,
  }, ...parts];
}

function fromResponse(responses: QuoteResponse[], divisions: ProjectDivision[], latestRequest: number): ContractorProposal[] {
  const [response] = responses;
  const { content, request } = response;
  const asked = request.content.divisions;
  const factor = vatFactor(content);
  const current = (id: string) => divisions.find(d => d.id === id);
  const isWhole = asked.length > 1;

  const vat = vatText(content);
  const isOld = request.version < latestRequest;
  const age = isOld ? [t('Responde à versão {{n}} do pedido, que já não é a atual', { n: request.version })] : [];
  const vatMissing = vat || undefined;
  const changedNote = t('A obra mudou desde este pedido');

  const extrasOf = (matches: (divisionId?: string) => boolean) =>
    (content.extras ?? []).filter(e => matches(e.divisionId)).map(e => ({ name: e.name, total: e.total * factor }));
  const general = isWhole ? extrasOf(id => !id) : [];
  const generalTotal = add(general.map(e => e.total));

  const base = {
    contractorName: content.name,
    responses,
    vatMissing,
    meta: [
      `${response.link_id ? t('recebido pelo link') : t('recebido em PDF')} ${day(response.created_at)}`,
      ...(responses.length > 1 ? [`${t('versão')} ${response.version}`] : []),
      ...(content.validity ? [`${t('validade')} ${content.validity}`] : []),
    ].join(' · '),
  };

  const parts = asked.flatMap((division): ContractorProposal[] => {
    const project = current(division.id);
    if (!project) return [];
    const changed = !sameWork(project, division);
    const shared = { ...base, id: `${response.id}:${division.id}`, divisionId: division.id, baseline: divisionTotal(project), ...(!isWhole && { comment: content.notes }), ...(isWhole && { partOf: response.id, meta: t('parte da proposta para a obra') }) };
    const common = [...(changed ? [changedNote] : []), ...age];

    if (content.mode === 'lines') {
      const prefix = `${division.id}:`;
      const items = content.items?.filter(i => i.id.startsWith(prefix)) ?? [];
      const extras = extrasOf(id => id === division.id || (!isWhole && !id));
      if (items.length + extras.length === 0) return [];
      const itemTotals = Object.fromEntries(items.map(i => [i.id.slice(prefix.length), i.total * factor]));
      const extraTotal = add(extras.map(e => e.total));
      const units = new Map(division.sections.flatMap(s => s.items).map(i => [i.id, i.unit]));
      const itemNotes = Object.fromEntries(items.flatMap(i => {
        const quantity = i.quantity === undefined ? '' : t('Orçou {{quantity}}', { quantity: `${formatQuantity(i.quantity)} ${unitLabel(units.get(i.id) ?? '')}`.trim() });
        const note = [quantity, i.note].filter(Boolean).join(' · ');
        return note ? [[i.id.slice(prefix.length), note]] : [];
      }));
      const missing = missingNote([project], () => itemTotals);
      return [{
        ...shared, itemTotals, itemNotes, extras, generalTotal,
        total: add(Object.values(itemTotals)) + extraTotal,
        isComplete: missing.length === 0 && !changed && !vat,
        notes: [
          ...missing,
          ...common,
        ],
      }];
    }

    const total = content.mode === 'divisions' ? content.divisions?.find(d => d.id === division.id)?.total : isWhole ? undefined : content.total;
    if (total === undefined) return [];
    return [{ ...shared, extras: [], total: total * factor, isComplete: !changed && !vat, notes: [t('Preço global'), ...common] }];
  });

  if (!isWhole) return parts;

  const covered = content.mode === 'total' ? asked.map(d => d.id) : parts.map(p => p.divisionId!);
  const answered = new Set(content.items?.map(i => i.id));
  const lines = asked.flatMap(d => d.sections.flatMap(s => s.items));
  const priced = lines.filter(i => answered.has(i.id)).length;
  const changed = asked.some(d => { const project = current(d.id); return !project || !sameWork(project, d); }) || divisions.length > asked.length;
  return [{
    ...base,
    id: response.id,
    total: content.total * factor,
    extras: general,
    comment: content.notes,
    isComplete: !changed && !vat && (content.mode === 'lines' ? priced === lines.length : covered.length === asked.length),
    baseline: add(covered.flatMap(id => { const project = current(id); return project ? [divisionTotal(project)] : []; })),
    notes: [
      ...(content.mode === 'total' ? [t('Preço único para a obra')] : []),
      ...(content.mode === 'lines' && priced < lines.length ? [t('Só tem preço em {{n}} de {{total}} alíneas', { n: priced, total: lines.length })] : []),
      ...(content.mode === 'divisions' && covered.length < asked.length ? [t('Só tem preço em {{n}} de {{total}} divisões', { n: covered.length, total: asked.length })] : []),
      ...(changed ? [changedNote] : []), ...age,
    ],
  }, ...parts];
}

/** Quantas propostas são: uma resposta a várias divisões conta uma vez. */
export const countProposals = (proposals: ContractorProposal[]) =>
  new Set(proposals.map(p => p.partOf ?? p.id)).size;

/** Junta as propostas inseridas à mão e as respostas aos pedidos, prontas a comparar. */
export function buildProposals(
  divisions: ProjectDivision[],
  manual: ContractorBudgetWithItems[],
  responses: QuoteResponse[],
  latestRequest: number,
): ContractorProposal[] {
  const threads = new Map<string, QuoteResponse[]>();
  for (const r of [...responses].sort((a, b) => b.request.version - a.request.version || b.version - a.version)) {
    const key = r.link?.thread_id ?? r.id;
    threads.set(key, [...(threads.get(key) ?? []), r]);
  }
  return [
    ...manual.flatMap(cb => fromManual(cb, divisions)),
    ...[...threads.values()].flatMap(thread => fromResponse(thread, divisions, latestRequest)),
  ];
}
