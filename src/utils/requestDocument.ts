import type { QuoteContent } from '../types/quoteRequest';
import { t } from '../i18n';
import { clean, createLayout, docDate, generatedAt, M, wrap, type DocRow, type Measure, type SheetDocument } from './budgetDocument';
import { contextRows, MEASURES_NOTICE, numberedDivisions, REPLY_ITEMS } from './quoteRequest';
import { formatQuantity } from './numbers';
import { unitLabel } from './units';

/** Medidas dos blocos que só existem no pedido, em px como as de `M`. */
export const R = {
  label: 190, row: 26, line: 16, boxPad: 10,
  noticeGap: 16, noticeLine: 17,
  replyTitle: 28, replyNoteLine: 17, replyNoteGap: 12,
};

interface ReplyRow { cells: { id: string; label: string }[]; height: number }

/** Campos que o empreiteiro preenche; cada linha divide a largura pelos seus campos. */
const REPLY_ROWS: ReplyRow[] = [
  { cells: [{ id: 'total_sem_iva', label: 'Total sem IVA' }, { id: 'taxa_iva', label: 'Taxa de IVA' }, { id: 'total_com_iva', label: 'Total com IVA' }], height: 54 },
  { cells: [{ id: 'prazo', label: 'Prazo de execução' }, { id: 'inicio', label: 'Data de início possível' }, { id: 'validade', label: 'Validade da proposta' }], height: 54 },
  { cells: [{ id: 'exclusoes', label: 'O que fica de fora do preço' }], height: 84 },
  { cells: [{ id: 'observacoes', label: 'Observações' }], height: 72 },
  { cells: [{ id: 'empresa', label: 'Empresa' }, { id: 'contacto', label: 'Contacto' }, { id: 'assinatura', label: 'Data e assinatura' }], height: 60 },
];

export interface RequestDocument extends SheetDocument {
  intro: { rows: { label: string; lines: string[]; height: number }[]; height: number; notice: string[]; gap: number };
  reply: { note: string[]; fields: ReplyRow[]; gap: number };
}

export function buildRequestDocument(
  request: { version: number; createdAt: string; content: QuoteContent },
  now: Date,
  measure: Measure,
): RequestDocument {
  const { content } = request;
  const width = M.pageW - 2 * M.side;

  const title = wrap(clean(content.title), width - 160, s => measure(s, 'display600', 21, -0.4));
  const rows = contextRows(content.context).map(({ label, value }) => {
    const lines = value.split('\n').filter(line => line.trim())
      .flatMap(line => wrap(clean(line), width - R.label - 40, s => measure(s, 'body400', 12)));
    return { label, lines, height: R.row + (lines.length - 1) * R.line };
  });
  const boxHeight = rows.length ? rows.reduce((sum, r) => sum + r.height, 0) + 2 * R.boxPad : 0;
  const notice = wrap(t(MEASURES_NOTICE), width, s => measure(s, 'body600', 12));

  const layout = createLayout(M.headBase + title.length * M.titleLine + M.info);
  const introGap = layout.reserve(boxHeight + (boxHeight ? R.noticeGap : 0) + notice.length * R.noticeLine, M.firstGap);

  for (const division of numberedDivisions(content)) {
    for (const section of division.sections) {
      const heading = clean([division.title, section.title].filter(Boolean).join(' · ')).toUpperCase();
      layout.table({
        title: wrap(heading, width, s => measure(s, 'body700', 11, 0.77)),
        rows: section.items.map((item): DocRow => {
          const name = wrap(clean(item.name) || '—', M.cols[1] - 22, s => measure(s, 'body400', 12));
          return {
            id: item.id, index: item.ref, name,
            unit: unitLabel(item.unit),
            quantity: formatQuantity(item.quantity),
            price: '', total: '',
            height: M.row + (name.length - 1) * M.rowLine,
          };
        }),
        subtotal: '',
      });
    }
  }

  const note = [
    t('Preencha este PDF no computador, no telemóvel ou à mão e devolva-o a quem lho enviou.'),
    `${t('Indique na resposta:')} ${REPLY_ITEMS.map(i => t(i)).join(' · ')}.`,
  ].flatMap(line => wrap(line, width, s => measure(s, 'body400', 12)));
  const replyHeight = R.replyTitle + note.length * R.replyNoteLine + R.replyNoteGap
    + REPLY_ROWS.reduce((sum, f) => sum + f.height, 0);
  const replyGap = layout.reserve(replyHeight, M.summaryGap);

  return {
    heading: t('PEDIDO DE ORÇAMENTO'),
    title,
    plainTitle: `${t('Pedido de orçamento')} · ${title.join(' ')}`,
    reference: t('Sem preços: a preencher pelo empreiteiro'),
    info: [
      { label: t('DATA'), value: docDate(new Date(request.createdAt)) },
      { label: t('VERSÃO'), value: String(request.version) },
    ],
    footer: generatedAt(now),
    intro: { rows, height: boxHeight, notice, gap: introGap },
    reply: { note, fields: REPLY_ROWS, gap: replyGap },
    pages: layout.pages,
  };
}
