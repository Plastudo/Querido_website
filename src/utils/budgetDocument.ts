import type { BudgetSection, Region } from '../types';
import { dateLocale, t } from '../i18n';
import { unitLabel } from './units';

export interface PDFData {
  sections: BudgetSection[];
  title: string;
  region: Region;
  multiplier: number;
  materialTotal: number;
  laborTotal: number;
  overheadTotal?: number;
  grandTotal: number;
}

/** Medidas em px numa folha A4 de 794 × 1123. A pré-visualização e o PDF usam as mesmas. */
export const M = {
  pageW: 794, pageH: 1123, side: 48,
  titleLine: 26, headBase: 98, info: 66, foot: 42,
  firstGap: 28, sectionGap: 26, nextPageTop: 44, summaryGap: 30,
  sectionLine: 16, sectionTitleGap: 10,
  th: 32, row: 36, rowLine: 17, subtotal: 40,
  sumRow: 48, sumTotal: 72, noteGap: 18, noteLine: 16,
  cols: [34, 0, 56, 64, 96, 112],
};
M.cols[1] = M.pageW - 2 * M.side - 2 - M.cols.reduce((a, b) => a + b, 0);

export const COLOR = {
  clay: '#d97742', ink: '#1a1a18', stone: '#665e54', stoneSoft: '#736a5f',
  warm: '#faf7f2', line: '#e4e4e3', lineStrong: '#cdcdcc', white: '#ffffff', onDark: '#a3a3a2',
};

export type DocFont = 'body400' | 'body600' | 'body700' | 'display600' | 'display700';

export interface DocRow {
  id: string;
  index: number | string;
  name: string[];
  unit: string;
  quantity: string;
  price: string;
  total: string;
  height: number;
}

export interface DocTable {
  title: string[];
  rows: DocRow[];
  /** Ausente quando a tabela continua na página seguinte; vazio quando é para preencher à mão. */
  subtotal?: string;
  gap: number;
  height: number;
}

export interface DocPage {
  tables: DocTable[];
  summaryGap?: number;
}

export interface SheetDocument {
  heading: string;
  title: string[];
  plainTitle: string;
  reference: string;
  info: { label: string; value: string }[];
  footer: string;
  pages: DocPage[];
}

export interface BudgetDocument extends SheetDocument {
  summary: { label: string; value: string }[];
  grandTotal: string;
  note: string[];
}

const NOTE = 'Os valores apresentados são estimativas baseadas em preços médios de mercado em Portugal. '
  + 'Os preços finais podem variar consoante a empresa contratada, materiais escolhidos e condições da obra.';

const money = (n: number) =>
  new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(n).replace(/\s/g, '\u00a0');

const MISSING_GLYPHS = /[^\u0020-\u007e\u00a0-\u017e\u2013-\u2015\u2018-\u201a\u201c-\u201e\u2020-\u2022\u2026\u2030\u2039\u203a\u20ac\u2122\u2190\u2192\u2205\u2212\u2248\u2260\u2264\u2265]/gu;
export const clean = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim().replace(MISSING_GLYPHS, '-');

export type Measure = (text: string, font: DocFont, size: number, spacing?: number) => number;

export function wrap(text: string, width: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next) <= width) { line = next; continue; }
    if (line) lines.push(line);
    line = word;
    while (measure(line) > width) {
      let cut = line.length - 1;
      while (cut > 1 && measure(line.slice(0, cut)) > width) cut--;
      lines.push(line.slice(0, cut));
      line = line.slice(cut);
    }
  }
  lines.push(line);
  return lines;
}

export const docDate = (date: Date) =>
  date.toLocaleDateString(dateLocale(), { day: '2-digit', month: 'long', year: 'numeric' });

export const generatedAt = (now: Date) => t('Documento gerado em {{date}} às {{time}}', {
  date: docDate(now),
  time: now.toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' }),
});

function referenceFor(date: Date): string {
  const seed = String((date.getMonth() + 1) * 10000 + date.getDate() * 100 + date.getHours()).padStart(6, '0');
  return `#PB-${date.getFullYear()}-${seed}`;
}

const titleHeight = (t: Pick<DocTable, 'title'>) => t.title.length * M.sectionLine + M.sectionTitleGap;
const tableHeight = (t: Pick<DocTable, 'title' | 'rows' | 'subtotal'>) =>
  titleHeight(t) + 2 + M.th + t.rows.reduce((sum, r) => sum + r.height, 0) + (t.subtotal !== undefined ? M.subtotal : 0);

/** Distribui as tabelas pelas páginas; as que não cabem continuam na seguinte. */
export function createLayout(firstPageTop: number) {
  const bottom = M.pageH - M.foot - 24;
  const pages: DocPage[] = [{ tables: [] }];
  let y = firstPageTop;
  let isFresh = true;

  const gapFor = (gap: number) => {
    if (!isFresh) return gap;
    return pages.length === 1 ? M.firstGap : M.nextPageTop;
  };
  const newPage = () => { pages.push({ tables: [] }); y = 0; isFresh = true; };
  const place = (table: Pick<DocTable, 'title' | 'rows' | 'subtotal'>) => {
    const gap = gapFor(M.sectionGap);
    const height = tableHeight(table);
    pages[pages.length - 1].tables.push({ ...table, gap, height });
    y += gap + height;
    isFresh = false;
  };
  const fits = (height: number, gap: number) => y + gapFor(gap) + height <= bottom;

  const table = (whole: Pick<DocTable, 'title' | 'rows' | 'subtotal'>) => {
    if (fits(tableHeight(whole), M.sectionGap)) { place(whole); return; }
    if (!isFresh && M.nextPageTop + tableHeight(whole) <= bottom) { newPage(); place(whole); return; }

    let rest = whole.rows;
    while (rest.length > 0) {
      const last = { ...whole, rows: rest };
      if (fits(tableHeight(last), M.sectionGap)) { place(last); break; }
      let count = 0;
      while (count < rest.length - 1 && fits(tableHeight({ title: whole.title, rows: rest.slice(0, count + 1) }), M.sectionGap)) count++;
      if (count < 3 && !isFresh) { newPage(); continue; }
      count = Math.max(1, count);
      place({ title: whole.title, rows: rest.slice(0, count) });
      rest = rest.slice(count);
      if (rest.length > 0) newPage();
    }
  };

  /** Reserva espaço para um bloco e devolve a distância ao que está acima. */
  const reserve = (height: number, gap: number): number => {
    if (!fits(height, gap)) newPage();
    const top = gapFor(gap);
    y += top + height;
    isFresh = false;
    return top;
  };

  return { pages, table, reserve };
}

export function buildBudgetDocument(data: PDFData, now: Date, measure: Measure): BudgetDocument {
  const { multiplier, materialTotal, laborTotal, overheadTotal = 0, grandTotal } = data;
  const width = M.pageW - 2 * M.side;
  const nameWidth = M.cols[1] - 22;

  const title = wrap(clean(data.title), width - 160, s => measure(s, 'display600', 21, -0.4));
  const note = wrap(t(NOTE), width, s => measure(s, 'body400', 10));
  const summary = [
    { label: t('Materiais'), value: money(materialTotal) },
    { label: t('Mão de obra'), value: money(laborTotal) },
    ...(overheadTotal > 0
      ? [{ label: t('Custos indiretos'), value: money(overheadTotal) }]
      : []),
  ];

  const layout = createLayout(M.headBase + title.length * M.titleLine + M.info);

  for (const section of data.sections) {
    const items = section.items.filter(i => i.name.trim() || i.quantity > 0);
    if (items.length === 0) continue;

    const heading = wrap(clean(section.title).toUpperCase(), width, s => measure(s, 'body700', 11, 0.77));
    const rows: DocRow[] = items.map((item, i) => {
      const name = wrap(clean(item.name) || '—', nameWidth, s => measure(s, 'body400', 12));
      return {
        id: item.id,
        index: i + 1,
        name,
        unit: unitLabel(item.unit),
        quantity: (item.quantity % 1 === 0 ? String(item.quantity) : item.quantity.toFixed(2)).replace('.', ','),
        price: money(item.unitPrice * multiplier),
        total: money(item.totalPrice * multiplier),
        height: M.row + (name.length - 1) * M.rowLine,
      };
    });
    const subtotal = money(items.reduce((sum, i) => sum + i.totalPrice * multiplier, 0));
    const whole = { title: heading, rows, subtotal };

    layout.table(whole);
  }

  const summaryHeight = 2 + summary.length * M.sumRow + M.sumTotal + M.noteGap + note.length * M.noteLine;
  const summaryGap = layout.reserve(summaryHeight, M.summaryGap);
  layout.pages[layout.pages.length - 1].summaryGap = summaryGap;

  return {
    heading: t('ORÇAMENTO'),
    title,
    plainTitle: title.join(' '),
    reference: referenceFor(now),
    info: [{ label: t('DATA'), value: docDate(now) }],
    footer: generatedAt(now),
    summary,
    grandTotal: money(grandTotal),
    note,
    pages: layout.pages,
  };
}
