export const qtyFmt = (n: number) => n.toLocaleString('pt-PT', { maximumFractionDigits: 2 });

export const euros = (n: number) =>
  `${n.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }).replace(/\u202f/g, '\u00a0')}\u00a0€`;

export const parseNum = (s: string) => {
  const p = parseFloat(String(s).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(p) ? p : 0;
};

export const formatQuantity = (n: number) =>
  (n % 1 === 0 ? String(n) : n.toFixed(2)).replace('.', ',');

/** Lê um valor escrito à mão: "1 250,50 €", "1.250,50", "1250.5" ou "23 %". Devolve null se não for um número. */
export function parseAmount(text: string): number | null {
  const s = text.replace(/[\s\u00a0\u202f€%]|eur(os?)?/gi, '');
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const decimal = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
  const separators = s.replace(/\d/g, '');
  const isGrouping = (separators.length > 1 && new Set(separators).size === 1) || /^[1-9]\d{0,2}[.,]\d{3}$/.test(s);
  const n = decimal === -1 || isGrouping
    ? Number(s.replace(/[.,]/g, ''))
    : Number(`${s.slice(0, decimal).replace(/[.,]/g, '')}.${s.slice(decimal + 1)}`);
  return Number.isFinite(n) ? n : null;
}
