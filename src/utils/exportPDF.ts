import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { BudgetSection, Region, Unit } from '../types';

const UNIT_LABEL: Record<Unit, string> = { m2: 'm2', ml: 'ml', un: 'un', hr: 'h', vb: 'vb' };

const fmtPDF = (n: number) =>
  new Intl.NumberFormat('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n) + ' EUR';

// jsPDF's built-in Helvetica uses WinAnsiEncoding and cannot render
// multi-byte Unicode chars (€, —) or some accented glyphs reliably.
// Map every problematic char to a safe ASCII/Latin-1 equivalent.
function pdf(s: string): string {
  return s
    .normalize('NFD')
    // Remove all Unicode combining marks (U+0300..U+036F) via \p{M}
    .replace(/\p{M}/gu, '')
    // Replace anything above Latin-1 (U+00FF) that slipped through
    .replace(/[^ -ÿ]/gu, '-');
}

// Design tokens (RGB) — espelha src/styles/tokens.css ("Blueprint encontra lar")
const PRIMARY   = [217, 119, 66]  as [number, number, number]; // --clay
const TEXT      = [26, 26, 24]    as [number, number, number]; // --ink
const TEXT_SEC  = [140, 131, 120] as [number, number, number]; // --stone
const TEXT_TERT = [179, 168, 156] as [number, number, number]; // --stone-soft
const SURFACE   = [250, 247, 242] as [number, number, number]; // --paper-warm
const BORDER    = [205, 205, 204] as [number, number, number]; // --line-2 sobre --paper
const MATERIAL  = [189, 95, 47]   as [number, number, number]; // --clay-deep
const WHITE     = [255, 255, 255] as [number, number, number]; // --paper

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

function genRef(date: Date): string {
  const y = date.getFullYear();
  const seed = String((date.getMonth() + 1) * 10000 + date.getDate() * 100 + date.getHours()).padStart(6, '0');
  return `#PB-${y}-${seed}`;
}

export function exportPDF({
  sections,
  title,
  multiplier,
  materialTotal,
  laborTotal,
  overheadTotal = 0,
  grandTotal,
}: PDFData): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  const now = new Date();
  const ref = genRef(now);

  const date = now.toLocaleDateString('pt-PT', { day: '2-digit', month: 'long', year: 'numeric' });

  // ── Header ─────────────────────────────────────────────────────────────────
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...PRIMARY);
  doc.text('ORCAMENTO', margin, 13);

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...TEXT_TERT);
  doc.text(ref, margin, 19);

  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...TEXT);
  doc.text(pdf(title), margin, 28);

  // Branding right
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...PRIMARY);
  doc.text('Pato + Bravo', pageW - margin, 13, { align: 'right' });

  // Header separator
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.line(margin, 33, pageW - margin, 33);

  // ── Info bar ──────────────────────────────────────────────────────────────
  const infoY = 38;

  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...TEXT_TERT);
  doc.text('DATA', margin, infoY);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...TEXT);
  doc.text(pdf(date), margin, infoY + 5);

  // Info bar separator
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.line(margin, infoY + 9, pageW - margin, infoY + 9);

  let y = infoY + 15;

  // ── Sections ──────────────────────────────────────────────────────────────
  for (const section of sections) {
    const filledItems = section.items.filter(i => i.name.trim() || i.quantity > 0);
    if (filledItems.length === 0) continue;

    const sectionTotal = filledItems.reduce((sum, i) => sum + i.totalPrice * multiplier, 0);

    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...TEXT);
    doc.text(pdf(section.title.toUpperCase()), margin, y);

    const itemRows = filledItems.map((item, idx) => [
      String(idx + 1),
      pdf(item.name || '-'),
      UNIT_LABEL[item.unit] ?? item.unit,
      item.quantity % 1 === 0 ? String(item.quantity) : item.quantity.toFixed(2),
      fmtPDF(item.unitPrice * multiplier),
      fmtPDF(item.totalPrice * multiplier),
    ]);

    autoTable(doc, {
      startY: y + 3,
      head: [['#', 'Descricao', 'Unid.', 'Quant.', 'Preco un.', 'Total']],
      body: [
        ...itemRows,
        ['', '', '', '', 'Subtotal', fmtPDF(sectionTotal)],
      ],
      styles: {
        fontSize: 8,
        cellPadding: 2.8,
        valign: 'middle',
        lineColor: BORDER,
        lineWidth: 0.2,
        textColor: TEXT,
      },
      headStyles: {
        fillColor: SURFACE,
        textColor: TEXT_TERT,
        fontStyle: 'bold',
        fontSize: 7,
        halign: 'left',
      },
      alternateRowStyles: { fillColor: SURFACE },
      columnStyles: {
        0: { cellWidth: 7,  halign: 'center', textColor: TEXT_TERT },
        1: { cellWidth: 'auto' },
        2: { cellWidth: 14, halign: 'center', textColor: TEXT_SEC },
        3: { cellWidth: 16, halign: 'right',  textColor: TEXT_SEC },
        4: { cellWidth: 30, halign: 'right',  textColor: TEXT_SEC },
        5: { cellWidth: 30, halign: 'right',  fontStyle: 'bold' },
      },
      didParseCell(data) {
        const isSubtotal = data.section === 'body' && data.row.index === itemRows.length;
        if (isSubtotal) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = SURFACE;
          if (data.column.index === 4) {
            data.cell.styles.textColor = TEXT_TERT;
            data.cell.styles.fontSize = 7;
          }
          if (data.column.index === 5) {
            data.cell.styles.textColor = PRIMARY;
            data.cell.styles.fontSize = 9;
          }
        }
      },
      margin: { left: margin, right: margin },
    });

    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  }

  // ── Summary ───────────────────────────────────────────────────────────────
  const summaryRows: [string, string][] = [
    ['Materiais',         fmtPDF(materialTotal)],
    ['Mao-de-obra',       fmtPDF(laborTotal)],
  ];
  if (overheadTotal > 0) summaryRows.push(['Custos indiretos', fmtPDF(overheadTotal)]);
  summaryRows.push(['Total geral', fmtPDF(grandTotal)]);
  const totalRowIdx = summaryRows.length - 1;

  autoTable(doc, {
    startY: y + 2,
    body: summaryRows,
    styles: { fontSize: 9, cellPadding: 3.5, lineWidth: 0.2, lineColor: BORDER },
    columnStyles: {
      0: { cellWidth: 'auto', textColor: TEXT_SEC },
      1: { cellWidth: 48, halign: 'right', fontStyle: 'bold' },
    },
    didParseCell(data) {
      if (data.row.index === 0) {
        data.cell.styles.textColor = MATERIAL;
        if (data.column.index === 1) data.cell.styles.textColor = MATERIAL;
      }
      if (data.row.index === 1) {
        data.cell.styles.textColor = PRIMARY;
        if (data.column.index === 1) data.cell.styles.textColor = PRIMARY;
      }
      if (data.row.index === totalRowIdx) {
        data.cell.styles.fillColor = TEXT;
        data.cell.styles.textColor = WHITE;
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fontSize = 11;
        data.cell.styles.cellPadding = 5;
      }
    },
    margin: { left: margin, right: margin },
  });

  // Disclaimer
  const summaryEndY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...TEXT_TERT);
  doc.text(
    'Os valores apresentados sao estimativas baseadas em precos medios de mercado em Portugal.',
    margin,
    summaryEndY,
  );
  doc.text(
    'Os precos finais podem variar consoante a empresa contratada, materiais e condicoes da obra.',
    margin,
    summaryEndY + 4,
  );

  // ── Footer on every page ──────────────────────────────────────────────────
  const totalPages = (doc.internal as unknown as { getNumberOfPages: () => number }).getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.3);
    const footerY = doc.internal.pageSize.getHeight() - 12;
    doc.line(margin, footerY - 2, pageW - margin, footerY - 2);

    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...TEXT_TERT);
    doc.text(`Documento gerado em ${pdf(date)}`, margin, footerY + 2);
    doc.text(`Pagina ${p} de ${totalPages} - Pato + Bravo`, pageW - margin, footerY + 2, { align: 'right' });
  }

  const slug = title.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
  doc.save(`orcamento_${slug}_${now.toISOString().slice(0, 10)}.pdf`);
}
