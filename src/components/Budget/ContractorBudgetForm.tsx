import { useState } from 'react';
import type { ContractorBudgetInput, ContractorItemInput } from '../../services/contractorBudgetService';
import type { ContractorBudgetWithItems } from '../../types/questionnaire';
import type { DivisionAlinea, ProposalDivision } from './contractorBudgetTypes';
import type { QuoteAttachment } from '../../types/quoteRequest';
import { t } from '../../i18n';
import { draftRate, rateDraft, type ResponseDraft } from '../../utils/quoteResponse';
import AttachmentField from '../QuoteRequest/AttachmentField';
import VatFields from '../QuoteRequest/VatFields';

const fmt = (n: number) =>
  new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(n);

type RowMode = 'detail' | 'total';

interface RowState {
  optionId: number;
  sectionTitle: string;
  name: string;
  systemTotal: number;
  mode: RowMode;
  quantity: string;
  unitPrice: string;
  total: string;
}

function buildInitialRows(items: DivisionAlinea[], existing?: ContractorBudgetWithItems): RowState[] {
  const byOption = new Map((existing?.contractor_budget_items ?? []).map(it => [it.option_id, it]));
  return items.map(alinea => {
    const row = byOption.get(alinea.optionId);
    if (!row) {
      return {
        optionId: alinea.optionId, sectionTitle: alinea.sectionTitle, name: alinea.name,
        systemTotal: alinea.systemTotal, mode: 'total', quantity: '', unitPrice: '', total: '',
      };
    }
    const hasDetail = row.quantity != null && row.unit_price != null;
    return {
      optionId: alinea.optionId, sectionTitle: alinea.sectionTitle, name: alinea.name,
      systemTotal: alinea.systemTotal,
      mode: hasDetail ? 'detail' : 'total',
      quantity: row.quantity != null ? String(row.quantity) : '',
      unitPrice: row.unit_price != null ? String(row.unit_price) : '',
      total: String(row.total_price),
    };
  });
}

function parseNum(v: string): number | null {
  if (v.trim() === '') return null;
  const n = parseFloat(v.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function rowToInput(row: RowState): ContractorItemInput | null {
  if (row.mode === 'detail') {
    const quantity = parseNum(row.quantity);
    const unitPrice = parseNum(row.unitPrice);
    if (quantity == null || unitPrice == null) return null;
    return { optionId: row.optionId, quantity, unitPrice, totalPrice: quantity * unitPrice };
  }
  const total = parseNum(row.total);
  if (total == null) return null;
  return { optionId: row.optionId, quantity: null, unitPrice: null, totalPrice: total };
}

function rowTotal(row: RowState): number | null {
  if (row.mode === 'detail') {
    const q = parseNum(row.quantity), p = parseNum(row.unitPrice);
    return q != null && p != null ? q * p : null;
  }
  return parseNum(row.total);
}

// ─── Props ────────────────────────────────────────────────────────────────────

interface Props {
  /** com mais do que uma, o formulário pergunta para qual é a proposta */
  divisions: ProposalDivision[];
  existing?: ContractorBudgetWithItems;
  /** pode ser um preço único para todas as divisões */
  canBeWholeProject: boolean;
  /** Tenta ler o PDF do pedido preenchido; se não conseguir, devolve a explicação */
  onReadPdf?: (file: File) => Promise<string | null>;
  onSave: (divisionId: string | null, input: ContractorBudgetInput) => Promise<void>;
  onClose: () => void;
}

const WHOLE = 'whole';

export default function ContractorBudgetForm({ divisions, existing, canBeWholeProject, onReadPdf, onSave, onClose }: Props) {
  const [contractorName, setContractorName] = useState(existing?.contractor_name ?? '');
  const [division, setDivision] = useState<ProposalDivision | typeof WHOLE | null>(
    existing && !existing.client_budget_division_id ? WHOLE : divisions.length === 1 ? divisions[0] : null,
  );
  const [prefersGlobal, setPrefersGlobal] = useState(existing?.total_price != null);
  const [globalPrice, setGlobalPrice] = useState(existing?.total_price != null ? String(existing.total_price) : '');
  const [vat, setVat] = useState<Pick<ResponseDraft, 'vat' | 'rate' | 'otherRate'>>(() => {
    const included = existing?.vat_included;
    if (!existing) return { vat: null, rate: null, otherRate: '' };
    return { vat: included == null ? 'unknown' : included ? 'included' : 'excluded', ...rateDraft(existing.vat_rate) };
  });
  const [attachment, setAttachment] = useState<File | QuoteAttachment | null>(
    existing?.attachment_path ? { path: existing.attachment_path, name: existing.attachment_name ?? '' } : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const isGlobal = prefersGlobal || division === WHOLE;
  const [rowsByDivision, setRowsByDivision] = useState<Record<string, RowState[]>>(
    () => Object.fromEntries(divisions.map(d => [d.id, buildInitialRows(d.items, existing)])),
  );
  const rows = division && division !== WHOLE && !isGlobal ? rowsByDivision[division.id] : [];
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setRows = (update: (rows: RowState[]) => RowState[]) => {
    if (division && division !== WHOLE) setRowsByDivision(prev => ({ ...prev, [division.id]: update(prev[division.id]) }));
  };

  const updateRow = (optionId: number, patch: Partial<RowState>) =>
    setRows(prev => prev.map(r => (r.optionId === optionId ? { ...r, ...patch } : r)));

  const toggleMode = (optionId: number) =>
    setRows(prev => prev.map(r => (r.optionId === optionId
      ? { ...r, mode: r.mode === 'detail' ? 'total' : 'detail', quantity: '', unitPrice: '', total: '' }
      : r)));

  const grandTotal = isGlobal ? parseNum(globalPrice) ?? 0 : rows.reduce((sum, r) => sum + (rowTotal(r) ?? 0), 0);

  // Group rows by section, mirroring how the system budget itself is laid out.
  const sections: Array<{ title: string; rows: RowState[] }> = [];
  for (const row of rows) {
    let section = sections.find(s => s.title === row.sectionTitle);
    if (!section) { section = { title: row.sectionTitle, rows: [] }; sections.push(section); }
    section.rows.push(row);
  }

  const handlePdf = async (file: File) => {
    const problem = await onReadPdf!(file);
    if (!problem) return;
    setNotice(problem);
    setAttachment(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!contractorName.trim()) { setError(t('Indique o nome do empreiteiro.')); return; }
    if (!division) { setError(t('Escolha a divisão.')); return; }

    const itemInputs = rows.map(rowToInput).filter((it): it is ContractorItemInput => it !== null);
    if (isGlobal ? grandTotal <= 0 : itemInputs.length === 0) { setError(t('Introduza pelo menos um valor.')); return; }
    if (!vat.vat) { setError(t('Indique se os preços incluem IVA.')); return; }
    const vatRate = vat.vat === 'unknown' ? null : draftRate(vat);
    if (vat.vat === 'included' && vatRate === null) { setError(t('Para comparar preços com IVA é preciso saber a taxa.')); return; }
    if (vat.vat !== 'unknown' && vat.rate === 'other' && (vatRate === null || vatRate > 30)) { setError(t('Escreva a taxa de IVA, entre 0 e 30.')); return; }

    try {
      setIsSaving(true);
      await onSave(division === WHOLE ? null : division.id, {
        contractorName: contractorName.trim(),
        items: isGlobal ? [] : itemInputs,
        totalPrice: isGlobal ? grandTotal : null,
        vatIncluded: vat.vat === 'unknown' ? null : vat.vat === 'included',
        vatRate,
        attachment,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Erro ao guardar a proposta.'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="presentation"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
      className="cf"
    >
      <div
        role="dialog"
        aria-modal="true"
        className="cf__box"
      >
        {/* Cabeçalho */}
        <div className="cf__head">
          <h2>
            {existing ? t('Editar proposta de empreiteiro') : t('Nova proposta de empreiteiro')}
          </h2>
          <p>
            {existing && !existing.client_budget_division_id
              ? t('Preço único para a obra completa.')
              : divisions.length === 1
              ? <>{t('Divisão:')} <strong style={{ color: 'var(--ink)' }}>{divisions[0].label}</strong> {t('· introduza o valor recebido para cada alínea já prevista no orçamento do sistema.')}</>
              : t('Escolha a divisão e introduza o valor recebido para cada alínea.')}
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          {/* Corpo scrollável */}
          <div className="cf__body">
            {onReadPdf && (
              <div className="cf__pdf">
                <p>{t('O empreiteiro devolveu o PDF do pedido preenchido? Escolha-o e os valores entram sozinhos.')}</p>
                <AttachmentField label="" attachment={null} onChange={file => { if (file) void handlePdf(file); }} />
              </div>
            )}
            {notice && <p className="qr-warning" role="status">{notice}</p>}

            <label className="cf__label" htmlFor="cf-name">
              {t('Nome do empreiteiro')}
            </label>
            <input
              id="cf-name"
              className="cf__name"
              autoFocus
              type="text"
              value={contractorName}
              onChange={e => setContractorName(e.target.value)}
              placeholder={t('Ex.: Construções Silva & Filhos')}
            />

            {(divisions.length > 1 || (canBeWholeProject && !existing)) && (
              <div role="group" aria-labelledby="cf-division">
                <div id="cf-division" className="cf__label">
                  {t('Divisão')}
                </div>
                <div className="cf__divisions">
                  {divisions.map(d => (
                    <button key={d.id} type="button" className="bw-pill" aria-pressed={division === d} onClick={() => { setError(null); setDivision(d); }}>
                      {d.label}
                    </button>
                  ))}
                  {canBeWholeProject && (
                    <button type="button" className="bw-pill" aria-pressed={division === WHOLE} onClick={() => { setError(null); setDivision(WHOLE); }}>
                      {t('Obra completa')}
                    </button>
                  )}
                </div>
              </div>
            )}

            {division && division !== WHOLE && (
              <div role="group" aria-label={t('Tipo de preço')} className="cf__divisions">
                <button type="button" className="bw-pill" aria-pressed={!isGlobal} onClick={() => setPrefersGlobal(false)}>{t('Preço por alínea')}</button>
                <button type="button" className="bw-pill" aria-pressed={isGlobal} onClick={() => setPrefersGlobal(true)}>{t('Preço global')}</button>
              </div>
            )}

            {division && isGlobal && (
              <div className="cf__global">
                <label className="cf__label" htmlFor="cf-global">{division === WHOLE ? t('Preço para a obra toda (€)') : t('Preço para a divisão (€)')}</label>
                <input id="cf-global" className="cf__name" type="number" min={0} step={0.01} value={globalPrice} onChange={e => setGlobalPrice(e.target.value)} />
              </div>
            )}

            {sections.map(section => (
              <div key={section.title} className="cf__section">
                {section.title && <div className="cf__title">{section.title}</div>}
                {section.rows.map(row => (
                  <div key={row.optionId} className="cf__row">
                    <div>
                      <div>{row.name}</div>
                      <small>{t('sistema:')} {fmt(row.systemTotal)}</small>
                    </div>
                    <div className="cf__fields">
                      {row.mode === 'detail' ? (
                        <>
                          <label>
                            <span>{t('Quantidade')}</span>
                            <input type="number" min={0} step={0.01} value={row.quantity}
                              onChange={e => updateRow(row.optionId, { quantity: e.target.value })} />
                          </label>
                          <label>
                            <span>{t('Preço unit. (€)')}</span>
                            <input type="number" min={0} step={0.01} value={row.unitPrice}
                              onChange={e => updateRow(row.optionId, { unitPrice: e.target.value })} />
                          </label>
                        </>
                      ) : (
                        <label>
                          <span>{t('Valor total (€)')}</span>
                          <input type="number" min={0} step={0.01} value={row.total}
                            onChange={e => updateRow(row.optionId, { total: e.target.value })} />
                        </label>
                      )}
                      <button type="button" onClick={() => toggleMode(row.optionId)}>
                        {row.mode === 'detail' ? t('usar total') : t('usar qtd. × preço')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ))}

            {division && (
              <div className="cf__more">
                <VatFields draft={vat} onChange={patch => { setError(null); setVat(v => ({ ...v, ...patch })); }} canBeUnknown />
                <AttachmentField label={t('Orçamento do empreiteiro (PDF, opcional)')} attachment={attachment} onChange={setAttachment} />
              </div>
            )}
          </div>

          {/* Rodapé */}
          <div className="cf__foot">
            <div className="cf__total">
              <span>{t('Total')} </span>
              <strong>{fmt(grandTotal)}</strong>
            </div>
            {error && <span style={{ fontSize: 12, color: 'var(--danger)' }}>{error}</span>}
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isSaving}>
              {t('Cancelar')}
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSaving}>
              {isSaving ? t('A guardar…') : t('Guardar')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
