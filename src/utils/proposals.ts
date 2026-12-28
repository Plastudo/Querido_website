import type { ProjectDivision } from '../types';
import type { ContractorBudgetWithItems } from '../types/questionnaire';
import type { QuoteAttachment, QuoteDivision, QuoteResponse } from '../types/quoteRequest';
import { dateLocale, t } from '../i18n';
import { sectionsTotal } from './budgetTotal';
import { vatDivisor, vatText } from './quoteResponse';

/** Uma proposta na comparação. Os valores estão sempre sem IVA. */
export interface ContractorProposal {
  id: string;
  /** Vazio quando a proposta é para a obra ou para várias divisões */
  divisionId?: string;
  contractorName: string;
  total: number;
  /** Valor por alínea (BudgetItem.id → €); sem entrada = não inclui. Vazio num preço global */
  itemTotals?: Record<string, number>;
  /** Trabalhos que o empreiteiro acrescentou, já somados no total */
  extraTotal: number;
  /** Cobre exatamente a divisão: só assim entra na "Melhor combinação" */
  isComplete: boolean;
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

function missingNote(division: ProjectDivision, itemTotals: Record<string, number>): string[] {
  const items = activeItems(division);
  const priced = items.filter(i => itemTotals[i.id] !== undefined).length;
  return priced < items.length ? [t('Só tem preço em {{n}} de {{total}} alíneas', { n: priced, total: items.length })] : [];
}

function fromManual(cb: ContractorBudgetWithItems, divisions: ProjectDivision[]): ContractorProposal[] {
  const division = divisions.find(d => d.id === cb.client_budget_division_id);
  if (cb.client_budget_division_id && !division) return [];
  const divisor = vatDivisor({ vatIncluded: cb.vat_included, vatRate: cb.vat_rate });
  const isGlobal = cb.total_price != null;
  const itemTotals = isGlobal ? undefined
    : Object.fromEntries(cb.contractor_budget_items.map(it => [String(it.option_id), it.total_price / divisor]));
  const missing = division && itemTotals ? missingNote(division, itemTotals) : [];
  const vat = vatText({ vatIncluded: cb.vat_included, vatRate: cb.vat_rate });
  return [{
    id: cb.id,
    divisionId: division?.id,
    contractorName: cb.contractor_name,
    total: isGlobal ? cb.total_price! / divisor : add(Object.values(itemTotals!)),
    itemTotals,
    extraTotal: 0,
    isComplete: !!division && missing.length === 0,
    baseline: division ? divisionTotal(division) : add(divisions.map(divisionTotal)),
    attachment: cb.attachment_path ? { path: cb.attachment_path, name: cb.attachment_name ?? '' } : undefined,
    meta: `${t('recebido')} ${day(cb.created_at)}`,
    notes: [...missing, ...(isGlobal ? [t('Preço global')] : []), ...(vat ? [t(vat)] : [])],
  }];
}

function fromResponse(responses: QuoteResponse[], divisions: ProjectDivision[], latestRequest: number): ContractorProposal[] {
  const [response] = responses;
  const { content, request } = response;
  const asked = request.content.divisions;
  const divisor = vatDivisor(content);
  const current = (id: string) => divisions.find(d => d.id === id);
  const isWhole = asked.length > 1;

  const vat = vatText(content);
  const isOld = request.version < latestRequest;
  const age = isOld ? [t('Responde à versão {{n}} do pedido, que já não é a atual', { n: request.version })] : [];
  const vatNotes = vat ? [t(vat)] : [];
  const conditions = content.exclusions ? [t('Não inclui: {{text}}', { text: content.exclusions })] : [];
  const changedNote = t('A obra mudou desde este pedido');

  const base = {
    contractorName: content.name,
    responses,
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
    const shared = { ...base, id: `${response.id}:${division.id}`, divisionId: division.id, baseline: divisionTotal(project), ...(isWhole && { meta: t('parte da proposta para a obra') }) };
    const common = [...(changed ? [changedNote] : []), ...age, ...conditions, ...vatNotes];

    if (content.mode === 'lines') {
      const prefix = `${division.id}:`;
      const items = content.items?.filter(i => i.id.startsWith(prefix)) ?? [];
      const extras = content.extras?.filter(e => e.divisionId === division.id) ?? [];
      if (items.length + extras.length === 0) return [];
      const itemTotals = Object.fromEntries(items.map(i => [i.id.slice(prefix.length), i.total / divisor]));
      const extraTotal = add(extras.map(e => e.total)) / divisor;
      const missing = missingNote(project, itemTotals);
      const otherQuantities = items.filter(i => i.quantity !== undefined).length;
      return [{
        ...shared, itemTotals, extraTotal,
        total: add(Object.values(itemTotals)) + extraTotal,
        isComplete: missing.length === 0 && !changed,
        notes: [
          ...missing,
          ...(extras.length ? [t('Trabalhos acrescentados: {{n}}', { n: extras.length })] : []),
          ...(otherQuantities ? [t('Alíneas com outra quantidade: {{n}}', { n: otherQuantities })] : []),
          ...common,
        ],
      }];
    }

    const total = content.mode === 'divisions' ? content.divisions?.find(d => d.id === division.id)?.total : isWhole ? undefined : content.total;
    if (total === undefined) return [];
    return [{ ...shared, extraTotal: 0, total: total / divisor, isComplete: !changed, notes: [t('Preço global'), ...common] }];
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
    total: content.total / divisor,
    extraTotal: 0,
    isComplete: false,
    baseline: add(covered.flatMap(id => { const project = current(id); return project ? [divisionTotal(project)] : []; })),
    notes: [
      ...(content.mode === 'total' ? [t('Preço único para a obra: não entra na melhor combinação')] : []),
      ...(content.mode === 'lines' && priced < lines.length ? [t('Só tem preço em {{n}} de {{total}} alíneas', { n: priced, total: lines.length })] : []),
      ...(content.mode === 'divisions' && covered.length < asked.length ? [t('Só tem preço em {{n}} de {{total}} divisões', { n: covered.length, total: asked.length })] : []),
      ...(changed ? [changedNote] : []), ...age, ...conditions, ...vatNotes,
    ],
  }, ...parts];
}

/** Quantas propostas são: uma resposta a várias divisões conta uma vez. */
export const countProposals = (proposals: ContractorProposal[]) =>
  new Set(proposals.map(p => p.responses?.[0].id ?? p.id)).size;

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
