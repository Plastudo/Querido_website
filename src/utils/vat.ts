import { parseAmount, qtyFmt } from './numbers';

/** O IVA tal como se escolhe no formulário */
export interface VatDraft {
  vat: 'excluded' | 'included' | 'unknown' | null;
  rate: '6' | '23' | 'other' | 'unknown' | null;
  otherRate: string;
}

export const draftRate = (d: Pick<VatDraft, 'rate' | 'otherRate'>): number | null =>
  d.rate === 'other' ? parseAmount(d.otherRate) : d.rate === '6' || d.rate === '23' ? Number(d.rate) : null;

/** O cliente pode não saber o IVA; e, se já estiver incluído, a taxa não lhe faz falta. */
export function vatProblem(d: VatDraft, canBeUnknown: boolean): { key: 'vat' | 'rate'; message: string } | null {
  if (!d.vat) return { key: 'vat', message: 'Indique se os preços incluem IVA.' };
  if (canBeUnknown && d.vat !== 'excluded') return null;
  if (!d.rate || (!canBeUnknown && d.rate === 'unknown')) return { key: 'rate', message: 'Escolha a taxa de IVA.' };
  const rate = draftRate(d);
  return d.rate === 'other' && (rate === null || rate > 30) ? { key: 'rate', message: 'Escreva a taxa de IVA, entre 0 e 30.' } : null;
}

export const rateDraft = (rate: number | null | undefined): Pick<VatDraft, 'rate' | 'otherRate'> =>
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
