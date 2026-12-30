import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fileSlug } from '../../utils/projectName';
import { exportPDF } from '../../utils/exportPDF';
import { buildBudgetDocument, COLOR, M, type BudgetDocument, type DocFont, type DocTable, type PDFData } from '../../utils/budgetDocument';
import { fontStack, loadDocumentFonts, measureText } from '../../utils/documentFonts';
import { useProtectedAction } from '../../hooks/useProtectedAction';
import { t } from '../../i18n';

const type = (font: DocFont, size: number, color: string, spacing = 0): React.CSSProperties => ({
  fontFamily: fontStack(font), fontWeight: Number(font.slice(-3)), fontSize: size, color, letterSpacing: spacing,
});

const Lines = ({ lines }: { lines: string[] }) => lines.map((line, i) => <span key={i} className="pv-line">{line} </span>);

interface Props {
  data: PDFData;
  onClose: () => void;
}

export default function BudgetPreview({ data, onClose }: Props) {
  const { withAuth } = useProtectedAction();
  const rootRef = useRef<HTMLDivElement>(null);
  const [now] = useState(() => new Date());
  const [fontsReady, setFontsReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    rootRef.current?.focus();
    return () => { document.body.style.overflow = overflow; };
  }, []);

  useEffect(() => {
    let active = true;
    loadDocumentFonts().then(() => { if (active) setFontsReady(true); }, () => {});
    return () => { active = false; };
  }, []);

  // As linhas são cortadas à medida do tipo de letra, por isso repete-se quando ele chega.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const content = useMemo(() => buildBudgetDocument(data, now, measureText), [data, now, fontsReady]);
  const filename = `${t('orcamento')}_${fileSlug(data.title)}_${now.toISOString().slice(0, 10)}.pdf`;

  const download = async () => {
    setFailed(false);
    try {
      const fonts = await loadDocumentFonts();
      exportPDF(buildBudgetDocument(data, now, measureText), fonts, filename);
    } catch {
      setFailed(true);
    }
  };

  return createPortal(
    <div ref={rootRef} className="pv" role="region" aria-label={t('Pré-visualização do PDF')} tabIndex={-1}>
      <div className="pv-bar">
        <button className="pv-back" onClick={onClose}>
          <svg width="15" height="15" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M5 12l7 7M5 12l7-7" />
          </svg>
          {t('Pré-visualizar PDF')}
        </button>
        <span className="pv-file">
          {filename} · {content.pages.length} {content.pages.length === 1 ? t('página') : t('páginas')}
        </span>
        <button onClick={() => withAuth(download)} className="btn btn-primary btn--sm">
          <svg width="13" height="13" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" />
          </svg>
          {t('Descarregar')}
        </button>
      </div>
      {failed && <p className="pv-error" role="alert">{t('Não foi possível descarregar o PDF. Verifique a ligação à internet e tente novamente.')}</p>}

      <div className="pv-page">
        {content.pages.map((page, i) => (
          <article key={i} className="pv-sheet" aria-label={t('Página {{n}} de {{total}}', { n: i + 1, total: content.pages.length })} style={{ width: M.pageW, height: M.pageH }}>
            {i === 0 && <DocumentHead content={content} />}
            <div className="pv-pad">
              {page.tables.map((table, n) => <Table key={n} table={table} />)}
              {page.summaryGap !== undefined && <Summary content={content} gap={page.summaryGap} />}
            </div>
            <footer className="pv-foot pv-pad" style={{ height: M.foot, ...type('body400', 10, COLOR.stoneSoft) }}>
              <span>{content.footer}</span>
              <span>{t('Página {{n}} de {{total}}', { n: i + 1, total: content.pages.length })} · Pato + Bravo</span>
            </footer>
          </article>
        ))}
      </div>
    </div>,
    document.body,
  );
}

function DocumentHead({ content }: { content: BudgetDocument }) {
  return (
    <>
      <header className="pv-head pv-pad" style={{ height: M.headBase + content.title.length * M.titleLine }}>
        <div>
          <div style={{ ...type('body700', 10, COLOR.clay, 0.9), lineHeight: '16px' }}>{content.heading}</div>
          <div style={{ ...type('body400', 12, COLOR.stoneSoft, 0.3), lineHeight: '18px', margin: '2px 0 8px' }}>{content.reference}</div>
          <div style={{ ...type('display600', 21, COLOR.ink, -0.4), lineHeight: `${M.titleLine}px` }}><Lines lines={content.title} /></div>
        </div>
        <div style={{ ...type('display700', 19, COLOR.clay, -0.3), lineHeight: '28px' }}>Pato + Bravo</div>
      </header>
      <div className="pv-info pv-pad" style={{ height: M.info }}>
        {content.info.map(({ label, value }) => (
          <div key={label}>
            <div style={{ ...type('body600', 9.5, COLOR.stoneSoft, 0.66), lineHeight: '14px' }}>{label}</div>
            <div style={{ ...type('body400', 12.5, COLOR.ink), lineHeight: '20px', marginTop: 3 }}>{value}</div>
          </div>
        ))}
      </div>
    </>
  );
}

const HEADINGS = ['#', 'DESCRIÇÃO', 'UNID.', 'QUANT.', 'PREÇO UN.', 'TOTAL'];

function Table({ table }: { table: DocTable }) {
  return (
    <section style={{ paddingTop: table.gap }}>
      <h3 style={{ ...type('body700', 11, COLOR.ink, 0.77), lineHeight: `${M.sectionLine}px`, margin: `0 0 ${M.sectionTitleGap}px` }}>
        <Lines lines={table.title} />
      </h3>
      <div className="pv-box" style={{ borderColor: COLOR.line, borderRadius: 5 }}>
        <table className="pv-table">
          <colgroup>{M.cols.map((width, i) => <col key={i} style={{ width }} />)}</colgroup>
          <thead>
            <tr style={type('body700', 9.5, COLOR.stoneSoft, 0.66)}>
              {HEADINGS.map(h => <th key={h} scope="col" style={{ height: M.th }}>{t(h)}</th>)}
            </tr>
          </thead>
          <tbody>
            {table.rows.map(row => (
              <tr key={row.id} style={type('body400', 12, COLOR.stone)}>
                <td style={{ ...type('body400', 10, COLOR.stoneSoft), height: row.height }}>{row.index}</td>
                <td style={{ color: COLOR.ink, lineHeight: `${M.rowLine}px` }}>
                  <Lines lines={row.name} />
                </td>
                <td>{row.unit}</td>
                <td>{row.quantity}</td>
                <td>{row.price}</td>
                <td style={type('body600', 12, COLOR.ink)}>{row.total}</td>
              </tr>
            ))}
            {table.subtotal && (
              <tr className="pv-total" style={type('body600', 10.5, COLOR.stoneSoft, 0.63)}>
                <td style={{ height: M.subtotal }} />
                <td><span className="pv-subtotal">{t('SUBTOTAL')}</span></td>
                <td />
                <td />
                <td>{t('SUBTOTAL')}</td>
                <td style={type('body700', 13, COLOR.clay)}>{table.subtotal}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Summary({ content, gap }: { content: BudgetDocument; gap: number }) {
  return (
    <section style={{ paddingTop: gap }}>
      <div className="pv-box pv-summary" style={{ borderColor: COLOR.lineStrong, borderRadius: 8 }}>
        {content.summary.map(row => (
          <div key={row.label} className="pv-sum" style={{ height: M.sumRow }}>
            <span style={{ flex: 1, ...type('body400', 13, COLOR.stone) }}>{row.label}</span>
            <span style={type('display600', 14, COLOR.ink)}>{row.value}</span>
          </div>
        ))}
        <div className="pv-grand" style={{ height: M.sumTotal }}>
          <div>
            <div style={{ ...type('body600', 13.5, COLOR.white), lineHeight: '20px' }}>{t('Total geral')}</div>
            <div style={{ ...type('body400', 11, COLOR.onDark), lineHeight: '20px' }}>{t('Valores estimados, com IVA')}</div>
          </div>
          <span style={type('display700', 22, COLOR.white, -0.5)}>{content.grandTotal}</span>
        </div>
      </div>
      <p style={{ ...type('body400', 10, COLOR.stoneSoft), lineHeight: `${M.noteLine}px`, margin: `${M.noteGap}px 0 0` }}>
        <Lines lines={content.note} />
      </p>
    </section>
  );
}
