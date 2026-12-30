import type { QuoteContent } from '../types/quoteRequest';
import { t } from '../i18n';
import { readFormFields } from './formFields';
import { parseAmount } from './numbers';
import { numberedDivisions } from './quoteRequest';
import { formatQuantity } from './numbers';
import { emptyDraft, lineTotal, requestItems, type LineDraft, type ResponseDraft } from './quoteResponse';
import { euros } from './numbers';
import { rateDraft } from './vat';

/** Campo escondido que diz a que versão do pedido o PDF pertence */
export const REQUEST_VERSION_FIELD = 'pedido_versao';

export interface FilledRequest<T> {
  request: T;
  draft: ResponseDraft;
  /** O que não bate certo e o cliente deve confirmar */
  warnings: string[];
}

export type FilledRequestResult<T> =
  | ({ status: 'filled' } & FilledRequest<T>)
  /** `other`: é um pedido, mas de outra obra · `empty`: não tem preços · `none`: não é um pedido preenchível */
  | { status: 'other' | 'empty' | 'none' };

const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.05, b * 0.001);

/** Lê os valores que o empreiteiro escreveu nos campos do PDF do pedido. */
export async function readFilledRequest<T extends { version: number; content: QuoteContent }>(
  pdf: ArrayBuffer,
  requests: T[],
): Promise<FilledRequestResult<T>> {
  const fields = await readFormFields(pdf);
  const lineIds = Object.keys(fields).filter(name => name.startsWith('total:')).map(name => name.slice('total:'.length));
  if (lineIds.length === 0) return { status: 'none' };

  const request = requests.find(r => String(r.version) === fields[REQUEST_VERSION_FIELD]);
  const known = new Set(request ? requestItems(request.content).map(i => i.id) : []);
  if (!request || lineIds.length !== known.size || !lineIds.every(id => known.has(id))) return { status: 'other' };

  const warnings: string[] = [];
  const amount = (name: string, label: string) => {
    const text = fields[name] ?? '';
    const value = parseAmount(text);
    if (text && value === null) warnings.push(t('{{label}}: não foi possível ler "{{text}}".', { label, text }));
    return value;
  };

  const lines: Record<string, LineDraft> = {};
  let sum = 0;
  for (const division of numberedDivisions(request.content)) {
    for (const item of division.sections.flatMap(s => s.items)) {
      const label = `${item.ref} ${item.name}`;
      const unit = amount(`preco:${item.id}`, label);
      const total = amount(`total:${item.id}`, label);
      if (unit === null && total === null) continue;
      if (unit !== null && total !== null && !close(unit * item.quantity, total)) {
        warnings.push(t('{{label}}: {{quantity}} × {{unit}} não dá {{total}}. Ficou o total.', {
          label, quantity: formatQuantity(item.quantity), unit: euros(unit), total: euros(total),
        }));
      }
      const useUnit = unit !== null && (total === null || close(unit * item.quantity, total));
      lines[item.id] = { basis: useUnit ? 'unit' : 'total', value: (fields[useUnit ? `preco:${item.id}` : `total:${item.id}`]) };
      sum += lineTotal(item, lines[item.id]) ?? 0;
    }
  }

  const net = amount('total_sem_iva', t('Total sem IVA'));
  const gross = amount('total_com_iva', t('Total com IVA'));
  const rate = amount('taxa_iva', t('Taxa de IVA'));
  const hasLines = Object.keys(lines).length > 0;
  if (!hasLines && !net && !gross) return { status: 'empty' };
  if (hasLines && net !== null && !close(sum, net)) {
    warnings.push(t('As linhas somam {{sum}}, mas o total sem IVA indicado é {{total}}.', { sum: euros(sum), total: euros(net) }));
  }
  if (net !== null && gross !== null && rate !== null && !close(net * (1 + rate / 100), gross)) {
    warnings.push(t('O total com IVA indicado não corresponde à taxa de IVA.'));
  }

  const usesGross = !hasLines && !net;
  return {
    status: 'filled', request, warnings,
    draft: {
      ...emptyDraft(fields.empresa),
      mode: hasLines ? 'lines' : 'global', scope: 'total', lines,
      total: hasLines ? '' : fields[usesGross ? 'total_com_iva' : 'total_sem_iva'],
      vat: usesGross ? 'included' : 'excluded',
      ...rateDraft(rate),
      contact: fields.contacto ?? '', duration: fields.prazo ?? '', start: fields.inicio ?? '',
      validity: fields.validade ?? '', notes: [fields.exclusoes && t('Fora do preço: {{text}}', { text: fields.exclusoes }), fields.observacoes].filter(Boolean).join('\n').slice(0, 1000),
    },
  };
}
