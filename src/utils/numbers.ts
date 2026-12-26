export const qtyFmt = (n: number) => n.toLocaleString('pt-PT', { maximumFractionDigits: 2 });

export const parseNum = (s: string) => {
  const p = parseFloat(String(s).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(p) ? p : 0;
};
