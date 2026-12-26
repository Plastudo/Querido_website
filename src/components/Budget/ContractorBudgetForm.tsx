import { useState } from 'react';
import type { ContractorItemInput } from '../../services/contractorBudgetService';
import type { ContractorBudgetWithItems } from '../../types/questionnaire';
import type { DivisionAlinea, ProposalDivision } from './contractorBudgetTypes';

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
  onSave: (divisionId: number, contractorName: string, items: ContractorItemInput[]) => Promise<void>;
  onClose: () => void;
}

export default function ContractorBudgetForm({ divisions, existing, onSave, onClose }: Props) {
  const [contractorName, setContractorName] = useState(existing?.contractor_name ?? '');
  const [division, setDivision] = useState<ProposalDivision | null>(divisions.length === 1 ? divisions[0] : null);
  const [rowsByDivision, setRowsByDivision] = useState<Record<number, RowState[]>>(
    () => Object.fromEntries(divisions.map(d => [d.id, buildInitialRows(d.items, existing)])),
  );
  const rows = division ? rowsByDivision[division.id] : [];
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setRows = (update: (rows: RowState[]) => RowState[]) => {
    if (division) setRowsByDivision(prev => ({ ...prev, [division.id]: update(prev[division.id]) }));
  };

  const updateRow = (optionId: number, patch: Partial<RowState>) =>
    setRows(prev => prev.map(r => (r.optionId === optionId ? { ...r, ...patch } : r)));

  const toggleMode = (optionId: number) =>
    setRows(prev => prev.map(r => (r.optionId === optionId
      ? { ...r, mode: r.mode === 'detail' ? 'total' : 'detail', quantity: '', unitPrice: '', total: '' }
      : r)));

  const grandTotal = rows.reduce((sum, r) => sum + (rowTotal(r) ?? 0), 0);

  // Group rows by section, mirroring how the system budget itself is laid out.
  const sections: Array<{ title: string; rows: RowState[] }> = [];
  for (const row of rows) {
    let section = sections.find(s => s.title === row.sectionTitle);
    if (!section) { section = { title: row.sectionTitle, rows: [] }; sections.push(section); }
    section.rows.push(row);
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!contractorName.trim()) { setError('Indique o nome do empreiteiro.'); return; }
    if (!division) { setError('Escolha a divisão.'); return; }

    const itemInputs = rows.map(rowToInput).filter((it): it is ContractorItemInput => it !== null);
    if (itemInputs.length === 0) { setError('Introduza pelo menos um valor.'); return; }

    try {
      setIsSaving(true);
      await onSave(division.id, contractorName.trim(), itemInputs);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao guardar a proposta.');
    } finally {
      setIsSaving(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    width: '100%', fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 600,
    color: 'var(--ink)', textAlign: 'right', background: 'var(--sand)',
    border: '1px solid transparent', borderRadius: 'var(--radius)',
    padding: '7px 10px', outline: 'none',
  };

  return (
    <div
      role="presentation"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(26,22,18,0.45)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 100, padding: 24,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        style={{
          background: 'var(--color-bg-card, #fff)', borderRadius: 'var(--radius-card, 16px)',
          boxShadow: '0 24px 64px rgba(0,0,0,0.25)', width: '100%', maxWidth: 640,
          maxHeight: '86vh', display: 'flex', flexDirection: 'column', overflow: 'hidden',
        }}
      >
        {/* Cabeçalho */}
        <div style={{ padding: '22px 28px 16px', borderBottom: '1px solid rgba(26,26,24,0.07)' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 600, color: 'var(--ink)', margin: 0, letterSpacing: '-0.02em' }}>
            {existing ? 'Editar proposta de empreiteiro' : 'Nova proposta de empreiteiro'}
          </h2>
          <p style={{ fontSize: 13, color: 'var(--stone-soft)', marginTop: 6 }}>
            {divisions.length === 1
              ? <>Divisão: <strong style={{ color: 'var(--ink)' }}>{divisions[0].label}</strong> · introduza o valor recebido para cada alínea já prevista no orçamento do sistema.</>
              : 'Escolha a divisão e introduza o valor recebido para cada alínea.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          {/* Corpo scrollável */}
          <div style={{ padding: '18px 28px', overflowY: 'auto', flex: 1 }}>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 6 }}>
              Nome do empreiteiro
            </label>
            <input
              autoFocus
              type="text"
              value={contractorName}
              onChange={e => setContractorName(e.target.value)}
              placeholder="Ex.: Construções Silva & Filhos"
              style={{
                width: '100%', fontSize: 15, fontFamily: 'var(--font-family)', color: 'var(--ink)',
                border: '1px solid var(--color-border-card, #e5ddd3)', borderRadius: 'var(--radius)',
                padding: '9px 12px', outline: 'none', marginBottom: 22,
              }}
            />

            {divisions.length > 1 && (
              <div role="group" aria-labelledby="cf-division" style={{ marginBottom: 24 }}>
                <div id="cf-division" style={{ fontSize: 11, fontWeight: 600, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 10 }}>
                  Divisão
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  {divisions.map(d => (
                    <button key={d.id} type="button" className="bw-pill" aria-pressed={division?.id === d.id} onClick={() => { setError(null); setDivision(d); }}>
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {sections.map(section => (
              <div key={section.title} style={{ marginBottom: 18 }}>
                {section.title && (
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 500, color: 'var(--stone-soft)', textTransform: 'uppercase', letterSpacing: '0.09em', marginBottom: 8, paddingLeft: 10, borderLeft: '2px solid rgba(26,26,24,0.14)' }}>
                    {section.title}
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {section.rows.map(row => (
                    <div key={row.optionId} style={{ border: '1px solid rgba(26,26,24,0.07)', borderRadius: 'var(--radius)', padding: '12px 14px' }}>
                      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8 }}>
                        <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>{row.name}</span>
                        <span style={{ fontSize: 11, color: 'var(--stone-soft)' }}>
                          sistema: {fmt(row.systemTotal)}
                        </span>
                      </div>

                      {row.mode === 'detail' ? (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8, alignItems: 'center' }}>
                          <div>
                            <span style={{ fontSize: 10, color: 'var(--stone-soft)' }}>Quantidade</span>
                            <input type="number" min={0} step={0.01} value={row.quantity}
                              onChange={e => updateRow(row.optionId, { quantity: e.target.value })}
                              style={{ ...inputStyle, marginTop: 3 }} />
                          </div>
                          <div>
                            <span style={{ fontSize: 10, color: 'var(--stone-soft)' }}>Preço unit. (€)</span>
                            <input type="number" min={0} step={0.01} value={row.unitPrice}
                              onChange={e => updateRow(row.optionId, { unitPrice: e.target.value })}
                              style={{ ...inputStyle, marginTop: 3 }} />
                          </div>
                          <button type="button" onClick={() => toggleMode(row.optionId)}
                            style={{ fontSize: 11, color: 'var(--clay)', background: 'none', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', alignSelf: 'end', padding: '7px 0' }}>
                            usar total
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'center' }}>
                          <div>
                            <span style={{ fontSize: 10, color: 'var(--stone-soft)' }}>Valor total (€)</span>
                            <input type="number" min={0} step={0.01} value={row.total}
                              onChange={e => updateRow(row.optionId, { total: e.target.value })}
                              style={{ ...inputStyle, marginTop: 3 }} />
                          </div>
                          <button type="button" onClick={() => toggleMode(row.optionId)}
                            style={{ fontSize: 11, color: 'var(--clay)', background: 'none', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', alignSelf: 'end', padding: '7px 0' }}>
                            usar qtd. × preço
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Rodapé */}
          <div style={{ borderTop: '1px solid rgba(26,26,24,0.07)', padding: '14px 28px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 16px' }}>
            <div className="cf-total" style={{ flex: 1, whiteSpace: 'nowrap' }}>
              <span style={{ fontSize: 11, color: 'var(--stone-soft)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Total </span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 16, fontWeight: 700, color: 'var(--ink)' }}>{fmt(grandTotal)}</span>
            </div>
            {error && <span style={{ fontSize: 12, color: '#dc2626' }}>{error}</span>}
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isSaving}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSaving}>
              {isSaving ? 'A guardar…' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
