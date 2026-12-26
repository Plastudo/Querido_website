import jsPDF from 'jspdf';
import { COLOR, M, type BudgetDocument, type DocFont, type DocTable } from './budgetDocument';
import type { FontFiles } from './documentFonts';

const toBinary = (file: ArrayBuffer) => {
  let out = '';
  for (const byte of new Uint8Array(file)) out += String.fromCharCode(byte);
  return out;
};

interface TextOptions {
  font?: DocFont;
  size: number;
  color: string;
  align?: 'left' | 'center' | 'right';
  spacing?: number;
}

export function exportPDF(content: BudgetDocument, fonts: FontFiles, filename: string): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4', compress: true });
  const k = doc.internal.pageSize.getWidth() / M.pageW;
  const left = M.side;
  const right = M.pageW - M.side;

  doc.setProperties({ title: content.plainTitle, author: 'Pato + Bravo' });
  doc.setLanguage('pt');
  for (const font of Object.keys(fonts) as DocFont[]) {
    doc.addFileToVFS(`${font}.ttf`, toBinary(fonts[font]));
    doc.addFont(`${font}.ttf`, font, 'normal');
  }

  const text = (value: string, x: number, middle: number, { font = 'body400', size, color, align = 'left', spacing = 0 }: TextOptions) => {
    doc.setFont(font, 'normal');
    doc.setFontSize(size * k);
    doc.setTextColor(color);
    const width = doc.getStringUnitWidth(value) * size + spacing * value.length;
    const start = align === 'left' ? x : align === 'right' ? x - width : x - width / 2;
    doc.text(value, start * k, (middle + size * 0.348) * k, { charSpace: spacing * k });
  };
  const fill = (x: number, y: number, w: number, h: number, color: string) => {
    doc.setFillColor(color);
    doc.rect(x * k, y * k, w * k, h * k, 'F');
  };
  const rule = (x1: number, x2: number, y: number) => fill(x1, y - 1, x2 - x1, 1, COLOR.line);
  const dot = (x: number, y: number, size: number, color: string) => {
    doc.setFillColor(color);
    doc.circle(x * k, y * k, (size / 2) * k, 'F');
  };
  const box = (y: number, height: number, radius: number, border: string, draw: () => void) => {
    const path = (inset: number, style: 'S' | null) => doc.roundedRect(
      (left + inset) * k, (y + inset) * k, (right - left - 2 * inset) * k, (height - 2 * inset) * k,
      (radius - inset) * k, (radius - inset) * k, style,
    );
    doc.saveGraphicsState();
    path(0.5, null);
    doc.clip();
    doc.discardPath();
    draw();
    doc.restoreGraphicsState();
    doc.setDrawColor(border);
    doc.setLineWidth(k);
    path(0.5, 'S');
  };

  const edges = M.cols.reduce<number[]>((acc, w) => [...acc, acc[acc.length - 1] + w], [left + 1]);

  const drawTable = (table: DocTable, top: number) => {
    let y = top;
    for (const line of table.title) {
      text(line, left, y + M.sectionLine / 2, { font: 'body700', size: 11, color: COLOR.ink, spacing: 0.77 });
      y += M.sectionLine;
    }
    y += M.sectionTitleGap;

    box(y, top + table.height - y, 5, COLOR.line, () => {
      y += 1;
      fill(left, y - 1, right - left, M.th + 1, COLOR.warm);
      const head = (label: string, x: number, align: TextOptions['align']) =>
        text(label, x, y + (M.th - 1) / 2, { font: 'body700', size: 9.5, color: COLOR.stoneSoft, align, spacing: 0.66 });
      head('#', edges[0] + 19, 'center');
      head('DESCRIÇÃO', edges[1] + 10, 'left');
      head('UNID.', (edges[2] + edges[3]) / 2, 'center');
      head('QUANT.', edges[4] - 10, 'right');
      head('PREÇO UN.', edges[5] - 10, 'right');
      head('TOTAL', edges[6] - 14, 'right');
      y += M.th;
      rule(left, right, y);

      table.rows.forEach((row, i) => {
        const isLast = i === table.rows.length - 1 && !table.subtotal;
        const middle = y + (row.height - (isLast ? 0 : 1)) / 2;
        if (row.index % 2 === 0) fill(left, y, right - left, row.height, COLOR.zebra);
        text(String(row.index), edges[0] + 19, middle, { size: 10, color: COLOR.stoneSoft, align: 'center' });
        dot(edges[1] + 12.5, middle, 5, row.dot);
        row.name.forEach((line, n) =>
          text(line, edges[1] + 22, middle + (n - (row.name.length - 1) / 2) * M.rowLine, { size: 12, color: COLOR.ink }));
        text(row.unit, (edges[2] + edges[3]) / 2, middle, { size: 12, color: COLOR.stone, align: 'center' });
        text(row.quantity, edges[4] - 10, middle, { size: 12, color: COLOR.stone, align: 'right' });
        text(row.price, edges[5] - 10, middle, { size: 12, color: COLOR.stone, align: 'right' });
        text(row.total, edges[6] - 14, middle, { font: 'body600', size: 12, color: COLOR.ink, align: 'right' });
        y += row.height;
        if (!isLast) rule(left, right, y);
      });

      if (table.subtotal) {
        fill(left, y, right - left, M.subtotal + 1, COLOR.warm);
        text('SUBTOTAL', edges[5] - 10, y + M.subtotal / 2, { font: 'body600', size: 10.5, color: COLOR.stoneSoft, align: 'right', spacing: 0.63 });
        text(table.subtotal, edges[6] - 14, y + M.subtotal / 2, { font: 'body700', size: 13, color: COLOR.clay, align: 'right' });
      }
    });
  };

  const drawSummary = (top: number) => {
    const height = 2 + content.summary.length * M.sumRow + M.sumTotal;
    box(top, height, 8, COLOR.lineStrong, () => {
      let y = top + 1;
      for (const row of content.summary) {
        const middle = y + (M.sumRow - 1) / 2;
        dot(left + 23, middle, 8, row.dot);
        text(row.label, left + 36, middle, { size: 13, color: COLOR.stone });
        text(row.value, right - 19, middle, { font: 'display600', size: 14, color: row.color, align: 'right' });
        y += M.sumRow;
        rule(left, right, y);
      }
      fill(left, y, right - left, M.sumTotal + 1, COLOR.ink);
      text('Total geral', left + 19, y + 27, { font: 'body600', size: 13.5, color: COLOR.white });
      text('Valores estimados, sem IVA', left + 19, y + 47, { size: 11, color: COLOR.onDark });
      text(content.grandTotal, right - 19, y + M.sumTotal / 2, { font: 'display700', size: 22, color: COLOR.white, align: 'right', spacing: -0.5 });
    });
    content.note.forEach((line, i) =>
      text(line, left, top + height + M.noteGap + (i + 0.5) * M.noteLine, { size: 10, color: COLOR.stoneSoft }));
  };

  content.pages.forEach((page, index) => {
    if (index > 0) doc.addPage();
    let y = 0;

    if (index === 0) {
      text('ORÇAMENTO', left, 36, { font: 'body700', size: 10, color: COLOR.clay, spacing: 0.9 });
      text(content.reference, left, 55, { size: 12, color: COLOR.stoneSoft, spacing: 0.3 });
      content.title.forEach((line, i) =>
        text(line, left, 72 + (i + 0.5) * M.titleLine, { font: 'display600', size: 21, color: COLOR.ink, spacing: -0.4 }));
      text('Pato + Bravo', right, 42, { font: 'display700', size: 19, color: COLOR.clay, align: 'right', spacing: -0.3 });
      y = M.headBase + content.title.length * M.titleLine;
      rule(0, M.pageW, y);
      fill(0, y, M.pageW, M.info, COLOR.warm);
      text('DATA', left, y + 21, { font: 'body600', size: 9.5, color: COLOR.stoneSoft, spacing: 0.66 });
      text(content.date, left, y + 41, { size: 12.5, color: COLOR.ink });
      y += M.info;
      rule(0, M.pageW, y);
    }

    for (const table of page.tables) {
      drawTable(table, y + table.gap);
      y += table.gap + table.height;
    }
    if (page.summaryGap !== undefined) drawSummary(y + page.summaryGap);

    const footTop = M.pageH - M.foot;
    rule(0, M.pageW, footTop + 1);
    text(`Documento gerado em ${content.date} às ${content.time}`, left, footTop + 21.5, { size: 10, color: COLOR.stoneSoft });
    text(`Página ${index + 1} de ${content.pages.length} · Pato + Bravo`, right, footTop + 21.5, { size: 10, color: COLOR.stoneSoft, align: 'right' });
  });

  doc.save(filename);
}
