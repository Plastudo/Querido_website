import jsPDF from 'jspdf';
import { COLOR, M, type BudgetDocument, type DocFont, type DocTable } from './budgetDocument';
import type { FontFiles } from './documentFonts';
import type { FormField } from './formFields';
import { R, type RequestDocument } from './requestDocument';
import { t } from '../i18n';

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

/** Desenha o documento; `fields` são os espaços que o empreiteiro preenche num pedido. */
export function renderPDF(content: BudgetDocument | RequestDocument, fonts: FontFiles): { doc: jsPDF; fields: FormField[] } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4', compress: true });
  const k = doc.internal.pageSize.getWidth() / M.pageW;
  const left = M.side;
  const isRequest = 'reply' in content;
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
  const fields: FormField[] = [];
  const field = (name: string, label: string, x: number, y: number, w: number, h: number, options?: Pick<FormField, 'multiline' | 'align'>) =>
    fields.push({ name, label, page: doc.getNumberOfPages() - 1, x: x * k, y: y * k, width: w * k, height: h * k, ...options });
  const rule = (x1: number, x2: number, y: number) => fill(x1, y - 1, x2 - x1, 1, COLOR.line);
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
      head(t('DESCRIÇÃO'), edges[1] + 10, 'left');
      head(t('UNID.'), (edges[2] + edges[3]) / 2, 'center');
      head(t('QUANT.'), edges[4] - 10, 'right');
      head(t('PREÇO UN.'), edges[5] - 10, 'right');
      head(t('TOTAL'), edges[6] - 14, 'right');
      y += M.th;
      rule(left, right, y);
      if (isRequest) [edges[4], edges[5]].forEach(x => fill(x, y, 1, top + table.height - y, COLOR.line));

      table.rows.forEach((row, i) => {
        const isLast = i === table.rows.length - 1 && table.subtotal === undefined;
        const middle = y + (row.height - (isLast ? 0 : 1)) / 2;
        text(String(row.index), edges[0] + 19, middle, { size: 10, color: COLOR.stoneSoft, align: 'center' });
        row.name.forEach((line, n) =>
          text(line, edges[1] + 10, middle + (n - (row.name.length - 1) / 2) * M.rowLine, { size: 12, color: COLOR.ink }));
        text(row.unit, (edges[2] + edges[3]) / 2, middle, { size: 12, color: COLOR.stone, align: 'center' });
        text(row.quantity, edges[4] - 10, middle, { size: 12, color: COLOR.stone, align: 'right' });
        text(row.price, edges[5] - 10, middle, { size: 12, color: COLOR.stone, align: 'right' });
        text(row.total, edges[6] - 14, middle, { font: 'body600', size: 12, color: COLOR.ink, align: 'right' });
        if (isRequest) {
          const cell = (name: string, label: string, from: number, to: number) =>
            field(`${name}:${row.id}`, `${row.index} · ${label}`, from + 4, y + 4, to - from - 8, row.height - 9, { align: 'right' });
          cell('preco', t('PREÇO UN.'), edges[4], edges[5]);
          cell('total', t('TOTAL'), edges[5], edges[6]);
        }
        y += row.height;
        if (!isLast) rule(left, right, y);
      });

      if (table.subtotal !== undefined) {
        fill(left, y, right - left, M.subtotal + 1, COLOR.warm);
        text(t('SUBTOTAL'), edges[5] - 10, y + M.subtotal / 2, { font: 'body600', size: 10.5, color: COLOR.stoneSoft, align: 'right', spacing: 0.63 });
        text(table.subtotal, edges[6] - 14, y + M.subtotal / 2, { font: 'body700', size: 13, color: COLOR.clay, align: 'right' });
        if (isRequest) field(`subtotal:${table.rows[table.rows.length - 1].id}`, `${table.title.join(' ')} · ${t('SUBTOTAL')}`, edges[5] + 4, y + 5, edges[6] - edges[5] - 8, M.subtotal - 10, { align: 'right' });
      }
    });
  };

  const drawSummary = (content: BudgetDocument, top: number) => {
    const height = 2 + content.summary.length * M.sumRow + M.sumTotal;
    box(top, height, 8, COLOR.lineStrong, () => {
      let y = top + 1;
      for (const row of content.summary) {
        const middle = y + (M.sumRow - 1) / 2;
        text(row.label, left + 19, middle, { size: 13, color: COLOR.stone });
        text(row.value, right - 19, middle, { font: 'display600', size: 14, color: COLOR.ink, align: 'right' });
        y += M.sumRow;
        rule(left, right, y);
      }
      fill(left, y, right - left, M.sumTotal + 1, COLOR.ink);
      text(t('Total geral'), left + 19, y + 27, { font: 'body600', size: 13.5, color: COLOR.white });
      text(t('Valores estimados, sem IVA'), left + 19, y + 47, { size: 11, color: COLOR.onDark });
      text(content.grandTotal, right - 19, y + M.sumTotal / 2, { font: 'display700', size: 22, color: COLOR.white, align: 'right', spacing: -0.5 });
    });
    content.note.forEach((line, i) =>
      text(line, left, top + height + M.noteGap + (i + 0.5) * M.noteLine, { size: 10, color: COLOR.stoneSoft }));
  };

  const drawIntro = ({ intro }: RequestDocument, top: number): number => {
    let y = top;
    if (intro.rows.length > 0) {
      box(top, intro.height, 5, COLOR.line, () => {
        y += R.boxPad;
        for (const row of intro.rows) {
          text(row.label, left + 14, y + R.row / 2, { font: 'body600', size: 11, color: COLOR.stoneSoft });
          row.lines.forEach((line, i) =>
            text(line, left + 14 + R.label, y + R.row / 2 + i * R.line, { size: 12, color: COLOR.ink }));
          y += row.height;
        }
      });
      y = top + intro.height + R.noticeGap;
    }
    intro.notice.forEach((line, i) =>
      text(line, left, y + (i + 0.5) * R.noticeLine, { font: 'body600', size: 12, color: COLOR.ink }));
    return y + intro.notice.length * R.noticeLine;
  };

  const drawReply = ({ reply }: RequestDocument, top: number) => {
    text(t('RESPOSTA DO EMPREITEIRO'), left, top + 8, { font: 'body700', size: 11, color: COLOR.ink, spacing: 0.77 });
    reply.note.forEach((line, i) =>
      text(line, left, top + R.replyTitle + (i + 0.5) * R.replyNoteLine, { size: 12, color: COLOR.stone }));
    let y = top + R.replyTitle + reply.note.length * R.replyNoteLine + R.replyNoteGap;
    box(y, reply.fields.reduce((sum, f) => sum + f.height, 0), 5, COLOR.lineStrong, () => {
      reply.fields.forEach(({ cells, height }, n) => {
        const cell = (right - left) / cells.length;
        cells.forEach(({ id, label }, i) => {
          if (i > 0) fill(left + i * cell, y, 1, height, COLOR.line);
          text(t(label), left + i * cell + 14, y + 15, { font: 'body600', size: 10, color: COLOR.stoneSoft });
          field(id, t(label), left + i * cell + 10, y + 24, cell - 20, height - 29, { multiline: cells.length === 1 });
        });
        y += height;
        if (n < reply.fields.length - 1) rule(left, right, y);
      });
    });
  };

  content.pages.forEach((page, index) => {
    if (index > 0) doc.addPage();
    let y = 0;

    if (index === 0) {
      text(content.heading, left, 36, { font: 'body700', size: 10, color: COLOR.clay, spacing: 0.9 });
      text(content.reference, left, 55, { size: 12, color: COLOR.stoneSoft, spacing: 0.3 });
      content.title.forEach((line, i) =>
        text(line, left, 72 + (i + 0.5) * M.titleLine, { font: 'display600', size: 21, color: COLOR.ink, spacing: -0.4 }));
      text('Pato + Bravo', right, 42, { font: 'display700', size: 19, color: COLOR.clay, align: 'right', spacing: -0.3 });
      y = M.headBase + content.title.length * M.titleLine;
      rule(0, M.pageW, y);
      fill(0, y, M.pageW, M.info, COLOR.warm);
      content.info.forEach(({ label, value }, i) => {
        text(label, left + i * R.label, y + 21, { font: 'body600', size: 9.5, color: COLOR.stoneSoft, spacing: 0.66 });
        text(value, left + i * R.label, y + 41, { size: 12.5, color: COLOR.ink });
      });
      y += M.info;
      rule(0, M.pageW, y);
      if (isRequest) y = drawIntro(content, y + content.intro.gap);
    }

    for (const table of page.tables) {
      drawTable(table, y + table.gap);
      y += table.gap + table.height;
    }
    if (!isRequest && page.summaryGap !== undefined) drawSummary(content, y + page.summaryGap);
    if (isRequest && index === content.pages.length - 1) drawReply(content, y + content.reply.gap);

    const footTop = M.pageH - M.foot;
    rule(0, M.pageW, footTop + 1);
    text(content.footer, left, footTop + 21.5, { size: 10, color: COLOR.stoneSoft });
    text(`${t('Página {{n}} de {{total}}', { n: index + 1, total: content.pages.length })} · Pato + Bravo`, right, footTop + 21.5, { size: 10, color: COLOR.stoneSoft, align: 'right' });
  });

  return { doc, fields };
}

export function exportPDF(content: BudgetDocument, fonts: FontFiles, filename: string): void {
  renderPDF(content, fonts).doc.save(filename);
}
