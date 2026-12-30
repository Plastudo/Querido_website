import { useState, type ReactNode } from 'react';
import type { ContractorBudgetInput, ContractorItemInput } from '../../services/contractorBudgetService';
import type { ContractorBudgetWithItems } from '../../types/questionnaire';
import type { ProposalDivision } from './contractorBudgetTypes';
import DivisionPlan from './DivisionPlan';
import type { QuoteAttachment } from '../../types/quoteRequest';
import { t } from '../../i18n';
import { draftRate, rateDraft, vatProblem, type ResponseDraft } from '../../utils/quoteResponse';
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

function buildInitialRows({ id, items }: ProposalDivision, existing?: ContractorBudgetWithItems): RowState[] {
  const byOption = new Map((existing?.contractor_budget_items ?? [])
    .filter(it => (it.client_budget_division_id ?? existing!.client_budget_division_id) === id)
    .map(it => [it.option_id, it]));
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

function rowToInput(divisionId: string, row: RowState): ContractorItemInput | null {
  if (row.mode === 'detail') {
    const quantity = parseNum(row.quantity);
    const unitPrice = parseNum(row.unitPrice);
    if (quantity == null || unitPrice == null) return null;
    return { divisionId, optionId: row.optionId, quantity, unitPrice, totalPrice: quantity * unitPrice };
  }
  const total = parseNum(row.total);
  if (total == null) return null;
  return { divisionId, optionId: row.optionId, quantity: null, unitPrice: null, totalPrice: total };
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
  /** com mais do que uma, a proposta pode ser para todas ou só para uma */
  divisions: ProposalDivision[];
  existing?: ContractorBudgetWithItems;
  actions?: ReactNode;
  /** Tenta ler o PDF do pedido preenchido; se não conseguir, devolve a explicação */
  onReadPdf?: (file: File) => Promise<string | null>;
  onSave: (divisionId: string | null, input: ContractorBudgetInput) => Promise<void>;
  onClose: () => void;
}

const WHOLE = 'whole';

export default function ContractorBudgetForm({ divisions, existing, actions, onReadPdf, onSave, onClose }: Props) {
  const [contractorName, setContractorName] = useState(existing?.contractor_name ?? '');
  const [scope, setScope] = useState<string>(
    existing ? existing.client_budget_division_id ?? WHOLE : divisions.length === 1 ? divisions[0].id : WHOLE,
  );
  const [isGlobal, setIsGlobal] = useState(existing?.total_price != null);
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
  const [rowsByDivision, setRowsByDivision] = useState<Record<string, RowState[]>>(
    () => Object.fromEntries(divisions.map(d => [d.id, buildInitialRows(d, existing)])),
  );
  const priced = isGlobal ? [] : divisions.filter(d => scope === WHOLE || d.id === scope);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateRow = (divisionId: string, optionId: number, patch: Partial<RowState>) =>
    setRowsByDivision(prev => ({ ...prev, [divisionId]: prev[divisionId].map(r => (r.optionId === optionId ? { ...r, ...patch } : r)) }));

  const toggleMode = (divisionId: string, row: RowState) =>
    updateRow(divisionId, row.optionId, { mode: row.mode === 'detail' ? 'total' : 'detail', quantity: '', unitPrice: '', total: '' });

  const divisionSum = (id: string) => rowsByDivision[id].reduce((sum, r) => sum + (rowTotal(r) ?? 0), 0);
  const grandTotal = isGlobal ? parseNum(globalPrice) ?? 0 : priced.reduce((sum, d) => sum + divisionSum(d.id), 0);

  const sectionsOf = (id: string) => {
    const sections: Array<{ title: string; rows: RowState[] }> = [];
    for (const row of rowsByDivision[id]) {
      let section = sections.find(s => s.title === row.sectionTitle);
      if (!section) { section = { title: row.sectionTitle, rows: [] }; sections.push(section); }
      section.rows.push(row);
    }
    return sections;
  };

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

    const itemInputs = priced.flatMap(d => rowsByDivision[d.id].map(r => rowToInput(d.id, r))).filter((it): it is ContractorItemInput => it !== null);
    if (isGlobal ? grandTotal <= 0 : itemInputs.length === 0) { setError(t('Introduza pelo menos um valor.')); return; }
    const problem = vatProblem(vat, true);
    if (problem) { setError(t(problem.message)); return; }
    const vatRate = vat.vat === 'excluded' ? draftRate(vat) : null;

    try {
      setIsSaving(true);
      await onSave(scope === WHOLE ? null : scope, {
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
            {divisions.length === 1 && <><strong style={{ color: 'var(--ink)' }}>{divisions[0].label}</strong> · </>}
            {t('Deixe em branco o que o empreiteiro não incluiu.')}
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
              onChange={e => { setError(null); setContractorName(e.target.value); }}
              placeholder={t('Ex.: Construções Silva & Filhos')}
            />

            {divisions.length > 1 && !existing && (
              <div role="group" aria-labelledby="cf-division">
                <div id="cf-division" className="cf__label">
                  {t('Proposta para')}
                </div>
                <div className="cf__divisions">
                  {[{ id: WHOLE, label: t('Toda a obra') }, ...divisions].map(d => (
                    <button key={d.id} type="button" className="bw-pill" aria-pressed={scope === d.id} onClick={() => { setError(null); setScope(d.id); }}>
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div role="group" aria-labelledby="cf-price">
              <div id="cf-price" className="cf__label">{t('Tipo de preço')}</div>
              <div className="cf__divisions">
                <button type="button" className="bw-pill" aria-pressed={!isGlobal} onClick={() => setIsGlobal(false)}>{t('Preço por alínea')}</button>
                <button type="button" className="bw-pill" aria-pressed={isGlobal} onClick={() => setIsGlobal(true)}>{t('Preço global')}</button>
              </div>
            </div>

            {isGlobal && (
              <div className="cf__global">
                <label className="cf__label" htmlFor="cf-global">{scope === WHOLE ? t('Preço para a obra toda (€)') : t('Preço para a divisão (€)')}</label>
                <input id="cf-global" className="cf__name" type="number" min={0} step={0.01} value={globalPrice} onChange={e => setGlobalPrice(e.target.value)} />
              </div>
            )}

            {priced.map(d => (
              <section key={d.id} className="cf__division" aria-label={d.label}>
                {priced.length > 1 && (
                  <h3><DivisionPlan icon={d.icon} /><span>{d.label}</span><strong>{fmt(divisionSum(d.id))}</strong></h3>
                )}
                {sectionsOf(d.id).map(section => (
                  <div key={section.title} className="cf__section">
                    {section.title && <div className="cf__title">{section.title}</div>}
                    {section.rows.map(row => (
                      <div key={row.optionId} className="cf__row">
                        <div>
                          <div>{row.name}</div>
                          <small>{t('estimativa:')} {fmt(row.systemTotal)}</small>
                        </div>
                        <div className="cf__fields">
                          {row.mode === 'detail' ? (
                            <>
                              <label>
                                <span>{t('Quantidade')}</span>
                                <input type="number" min={0} step={0.01} value={row.quantity}
                                  onChange={e => updateRow(d.id, row.optionId, { quantity: e.target.value })} />
                              </label>
                              <label>
                                <span>{t('Preço unit. (€)')}</span>
                                <input type="number" min={0} step={0.01} value={row.unitPrice}
                                  onChange={e => updateRow(d.id, row.optionId, { unitPrice: e.target.value })} />
                              </label>
                            </>
                          ) : (
                            <label>
                              <span>{t('Valor total (€)')}</span>
                              <input type="number" min={0} step={0.01} value={row.total}
                                onChange={e => updateRow(d.id, row.optionId, { total: e.target.value })} />
                            </label>
                          )}
                          <button type="button" onClick={() => toggleMode(d.id, row)}>
                            {row.mode === 'detail' ? t('usar total') : t('usar qtd. × preço')}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </section>
            ))}

            <div className="cf__more">
              <VatFields draft={vat} onChange={patch => { setError(null); setVat(v => ({ ...v, ...patch })); }} canBeUnknown />
              <AttachmentField label={t('Orçamento do empreiteiro (PDF, opcional)')} attachment={attachment} onChange={setAttachment} />
            </div>
            {actions}
          </div>

          {/* Rodapé */}
          <div className="cf__foot">
            <div className="cf__total">
              <span>{t('Total')} </span>
              <strong>{fmt(grandTotal)}</strong>
            </div>
            {error && <span className="cf__error" role="alert">{error}</span>}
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
