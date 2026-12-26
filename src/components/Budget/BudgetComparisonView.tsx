import { Fragment, useEffect, useState } from 'react';
import type { ContractorBudgetWithItems } from '../../types/questionnaire';
import type { DivisionAlinea } from './contractorBudgetTypes';
import Money from './Money';

const SYSTEM_ID = 'system';
const EQUAL_EPSILON = 0.005; // half a cent — avoids flagging float rounding as a real deviation

interface Props {
  divisionLabel: string;
  items: DivisionAlinea[];
  contractorBudgets: ContractorBudgetWithItems[];
  onAdd: () => void;
  onEdit: (cb: ContractorBudgetWithItems) => void;
  onDelete: (cb: ContractorBudgetWithItems) => void;
}

interface Column {
  id: string;
  name: string;
  valueFor: (item: DivisionAlinea) => number | null;
  total: number;
}

function itemTotalFor(cb: ContractorBudgetWithItems, optionId: number): number | null {
  const row = cb.contractor_budget_items.find(it => it.option_id === optionId);
  return row ? row.total_price : null;
}

function contractorGrandTotal(cb: ContractorBudgetWithItems): number {
  return cb.contractor_budget_items.reduce((s, it) => s + it.total_price, 0);
}

function buildColumn(id: string, items: DivisionAlinea[], contractorBudgets: ContractorBudgetWithItems[]): Column | null {
  if (id === SYSTEM_ID) {
    return { id, name: 'Sistema', valueFor: item => item.systemTotal, total: items.reduce((s, it) => s + it.systemTotal, 0) };
  }
  const cb = contractorBudgets.find(c => c.id === id);
  if (!cb) return null;
  return { id, name: cb.contractor_name, valueFor: item => itemTotalFor(cb, item.optionId), total: contractorGrandTotal(cb) };
}

// Positive diff ('pos', ↓) = compared value below the baseline; negative ('neg', ↑) = above;
// equal values ('eq') get no arrow and a neutral color, never green or red.
type DevKind = 'pos' | 'neg' | 'eq';

function deviation(baseline: number, compared: number): { diff: number; pct: number; kind: DevKind; arrow: string } {
  const diff = baseline - compared;
  if (Math.abs(diff) < EQUAL_EPSILON) return { diff: 0, pct: 0, kind: 'eq', arrow: '=' };
  if (baseline <= 0) return { diff, pct: 0, kind: diff >= 0 ? 'pos' : 'neg', arrow: diff >= 0 ? '↓' : '↑' };
  const pct = (diff / baseline) * 100;
  return { diff, pct, kind: diff >= 0 ? 'pos' : 'neg', arrow: diff >= 0 ? '↓' : '↑' };
}

const PILL: Record<DevKind, { text: string; lightBg: string; lightBorder: string; strongBg: string; strongShadow: string }> = {
  pos: { text: '#0ca30c', lightBg: 'rgba(12,163,12,0.10)', lightBorder: 'rgba(12,163,12,0.28)', strongBg: '#0ca30c', strongShadow: 'rgba(12,163,12,.28)' },
  neg: { text: 'var(--danger)', lightBg: 'var(--danger-soft)', lightBorder: 'var(--danger-line)', strongBg: 'var(--danger)', strongShadow: 'var(--danger-line)' },
  eq: { text: 'var(--stone-soft)', lightBg: 'rgba(140,131,120,0.09)', lightBorder: 'rgba(140,131,120,0.25)', strongBg: 'var(--stone)', strongShadow: 'rgba(140,131,120,.25)' },
};

// Reservado ao total (rodapé) — é a única diferença que precisa de se destacar
// como selo. As linhas de item usam DeltaText, só texto colorido.
function DeltaBadge({ dev }: { dev: ReturnType<typeof deviation> }) {
  const p = PILL[dev.kind];
  return (
    <span
      style={{
        display: 'inline-block', textAlign: 'center', borderRadius: 999, overflowWrap: 'anywhere',
        // min() em vez de um mínimo fixo: garante o mesmo tamanho quando há
        // espaço, mas deixa de impor esse mínimo se a coluna for mais
        // estreita do que isso — nunca força a caixa a sair da célula.
        minWidth: 'min(110px, 100%)', maxWidth: '100%', boxSizing: 'border-box',
        fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 11, padding: '7px 10px',
        background: p.strongBg, color: '#fff', boxShadow: `0 6px 14px ${p.strongShadow}`,
      }}
    >
      {dev.arrow} <Money value={Math.abs(dev.diff)} /> · {Math.abs(dev.pct).toFixed(1)}%
    </span>
  );
}

// Linhas de item: só o valor colorido (verde/vermelho/neutro), sem selo —
// o destaque de "tag" fica reservado ao total, para não competir por atenção
// linha a linha.
function DeltaText({ dev }: { dev: ReturnType<typeof deviation> }) {
  const p = PILL[dev.kind];
  return (
    // Encostado à esquerda da célula (não centrado) — dá o máximo de largura
    // disponível ao texto para caber numa só linha, e como todas as linhas
    // partilham a mesma margem esquerda da célula, as setas já ficam
    // naturalmente alinhadas na vertical sem precisar de largura fixa.
    <span style={{ whiteSpace: 'nowrap', fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: 13, color: p.text }}>
      {dev.arrow} <Money value={Math.abs(dev.diff)} /> · {Math.abs(dev.pct).toFixed(1)}%
    </span>
  );
}

function EditIcon() {
  return (
    <svg width="12" height="12" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="12" height="12" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
  );
}

function CompareIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="10" width="7" height="11" rx="1" />
      <rect x="14" y="4" width="7" height="17" rx="1" />
    </svg>
  );
}

// ─── Cor por identidade, não por posição ────────────────────────────────────
// O laranja (clay) é exclusivo do Sistema — nunca de um orçamento de
// empreiteiro, mesmo que este caia no "slot" da esquerda (baseline) por ter
// sido selecionado primeiro. A cor segue o ID, não a posição na comparação.
type Tone = 'system' | 'contractor';

function toneOf(id: string): Tone {
  return id === SYSTEM_ID ? 'system' : 'contractor';
}

const TONE: Record<Tone, { tint: string; tintStrong: string; accent: string; totalColor: string }> = {
  system: { tint: 'rgba(217,119,66,0.06)', tintStrong: 'rgba(217,119,66,0.10)', accent: 'var(--clay)', totalColor: 'var(--clay)' },
  contractor: { tint: 'rgba(140,131,120,0.065)', tintStrong: 'rgba(140,131,120,0.12)', accent: 'var(--stone)', totalColor: 'var(--ink)' },
};

// ─── Painel lateral: lista de orçamentos e seleção dos 2 a comparar ─────────
// A seleção só é interativa quando há mais que um orçamento de empreiteiro —
// com 0 ou 1, o par a comparar é o único possível, sem escolha a fazer.

interface SidebarProps {
  items: DivisionAlinea[];
  contractorBudgets: ContractorBudgetWithItems[];
  selectedIds: string[];
  interactive: boolean;
  onToggleSelect: (id: string) => void;
  onEdit: (cb: ContractorBudgetWithItems) => void;
  onDelete: (cb: ContractorBudgetWithItems) => void;
}

function BudgetSidebar({ items, contractorBudgets, selectedIds, interactive, onToggleSelect, onEdit, onDelete }: SidebarProps) {
  const rows: Array<{ id: string; name: string; total: number; contractor?: ContractorBudgetWithItems }> = [
    { id: SYSTEM_ID, name: 'Sistema', total: items.reduce((s, it) => s + it.systemTotal, 0) },
    ...contractorBudgets.map(cb => ({ id: cb.id, name: cb.contractor_name, total: contractorGrandTotal(cb), contractor: cb })),
  ];

  const note = !interactive
    ? 'Adicione outro orçamento para poder escolher quais comparar.'
    : 'Compare dois orçamentos de cada vez, alínea a alínea. Desmarque um para escolher outro.';

  return (
    <div style={{ flex: '1 1 260px', maxWidth: 308, minWidth: 0, background: 'var(--paper)', borderRadius: 16, padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '2px 2px 0' }}>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 600, letterSpacing: '0.18em', color: 'var(--stone-soft)' }}>ORÇAMENTOS</span>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, color: 'var(--clay)', background: 'rgba(217,119,66,0.14)', borderRadius: 999, padding: '3px 9px' }}>
          {selectedIds.length} / 2
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {rows.map(row => {
          const role: 'baseline' | 'compared' | undefined =
            selectedIds[0] === row.id ? 'baseline' : selectedIds[1] === row.id ? 'compared' : undefined;
          const selected = role !== undefined;
          const disabled = !interactive || (!selected && selectedIds.length >= 2);
          const tone = TONE[toneOf(row.id)];

          const border = selected ? tone.accent : 'var(--sand)';
          const background = selected ? tone.tint : 'var(--paper)';
          const checkboxBg = selected ? tone.accent : 'transparent';
          const nameColor = selected ? 'var(--ink)' : 'var(--ink-soft)';
          const nameWeight = selected ? 600 : 500;
          const valueColor = selected ? 'var(--ink)' : 'var(--stone)';
          const valueWeight = selected ? 700 : 600;

          return (
            <label
              key={row.id}
              title={!interactive ? undefined : disabled ? 'Só pode comparar 2 orçamentos de cada vez' : undefined}
              style={{
                display: 'flex', alignItems: 'center', gap: 9,
                border: `${role ? 1.5 : 1}px solid ${border}`, background, borderRadius: 9, padding: '7px 10px',
                cursor: disabled ? (interactive ? 'not-allowed' : 'default') : 'pointer',
                opacity: disabled && interactive ? 0.5 : 1,
              }}
            >
              <input type="checkbox" checked={selected} disabled={disabled} onChange={() => onToggleSelect(row.id)} style={{ display: 'none' }} />
              <div style={{
                width: 14, height: 14, borderRadius: 4, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: checkboxBg, border: role ? 'none' : '1.5px solid var(--sand-deep)',
                color: '#fff', fontSize: 9, fontWeight: 800, fontFamily: 'var(--font-mono)',
              }}>
                {selected ? '✓' : ''}
              </div>

              <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 7 }}>
                {selected && <span style={{ width: 7, height: 7, borderRadius: '50%', background: tone.accent, flexShrink: 0 }} />}
                <span style={{
                  minWidth: 0, flex: 1,
                  fontSize: 13.5, fontWeight: nameWeight, color: nameColor,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>
                  {row.name}
                </span>
              </div>

              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: valueWeight, color: valueColor, flexShrink: 0 }}>
                <Money value={row.total} />
              </span>

              {row.contractor && (
                <span style={{ display: 'flex', gap: 1, flexShrink: 0 }}>
                  <button
                    type="button"
                    onClick={e => { e.preventDefault(); onEdit(row.contractor!); }}
                    title="Editar" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, display: 'flex', color: 'var(--stone-soft)' }}
                  >
                    <EditIcon />
                  </button>
                  <button
                    type="button"
                    onClick={e => { e.preventDefault(); onDelete(row.contractor!); }}
                    title="Eliminar" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, display: 'flex', color: 'var(--stone-soft)' }}
                  >
                    <TrashIcon />
                  </button>
                </span>
              )}
            </label>
          );
        })}
      </div>

      <span style={{ marginTop: 'auto', fontSize: 12.5, lineHeight: 1.5, color: 'var(--stone-soft)' }}>{note}</span>
    </div>
  );
}

// ─── Table ──────────────────────────────────────────────────────────────────

// As três colunas (baseline + Δ + compared) partilham uma única moldura —
// mesma cor no topo, no fundo e nos dois lados exteriores, e as divisórias
// internas usam essa mesma cor a tracejado — para lerem como UM cartão com
// zonas coloridas, não três cartões separados. Só o tom de fundo (tint) e o
// texto do total diferenciam cada coluna.
// Larguras em % (não px) — as colunas encolhem juntas e proporcionalmente em
// qualquer largura de ecrã; nada força a tabela a ser mais larga do que o
// espaço disponível, por isso nunca precisa de scroll horizontal.
const VALUE_COL_WIDTH = '25%';
const DELTA_COL_WIDTH = '20%';
const FRAME_BORDER = 'var(--sand-deep)';
const ROW_DIVIDER = 'rgba(26,26,24,0.06)';

function ComparisonTable({ items, baseline, compared }: { items: DivisionAlinea[]; baseline: Column; compared: Column }) {
  // A cor de cada coluna segue a identidade (Sistema = laranja; empreiteiro =
  // cinza), não a posição — o Sistema fica sempre laranja mesmo que caia no
  // slot da direita ("compared").
  const baselineTone = TONE[toneOf(baseline.id)];
  const comparedTone = TONE[toneOf(compared.id)];

  // Sem whiteSpace:nowrap — um valor que não caiba quebra para 2 linhas em
  // vez de alargar a coluna (e obrigar a tabela toda a fazer scroll).
  // overflowWrap:'anywhere' é a rede de segurança final: o separador entre o
  // número e o "€" é um espaço não separável (Intl.NumberFormat), por isso
  // sem isto o browser não tinha onde quebrar e o valor transbordava por
  // cima da coluna vizinha em ecrãs muito estreitos.
  const valueStyle: React.CSSProperties = {
    padding: '8px 16px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 600, color: 'var(--ink)', overflowWrap: 'anywhere',
  };
  const sectionLabelStyle: React.CSSProperties = {
    fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 500,
    color: 'var(--stone-soft)', textTransform: 'uppercase', letterSpacing: '0.12em',
    paddingLeft: 10, borderLeft: '2px solid rgba(26,26,24,0.14)',
  };

  // edge = qual lado fica arredondado/fechado (o lado que dá para a coluna Δ
  // fica sempre reto, só o lado exterior de cada painel arredonda e fecha).
  // A cor da moldura é sempre a mesma (FRAME_BORDER) — só o tint de fundo muda.
  const panelCell = (tint: string, part: 'top' | 'mid' | 'bottom', edge: 'left' | 'right'): React.CSSProperties => {
    const style: React.CSSProperties = { background: tint };
    if (edge === 'left') style.borderLeft = `1px solid ${FRAME_BORDER}`;
    else style.borderRight = `1px solid ${FRAME_BORDER}`;
    if (part === 'top') {
      style.borderTop = `1px solid ${FRAME_BORDER}`;
      if (edge === 'left') style.borderTopLeftRadius = 10; else style.borderTopRightRadius = 10;
    }
    if (part === 'bottom') {
      style.borderBottom = `1px solid ${FRAME_BORDER}`;
      if (edge === 'left') style.borderBottomLeftRadius = 10; else style.borderBottomRightRadius = 10;
    }
    return style;
  };

  // Sem borda vertical (esquerda/direita) — a coluna Δ só deve ter linhas
  // horizontais de separação, tal como as colunas de orçamento ao lado, em
  // vez de aparentar uma caixa isolada dentro do cartão.
  const deltaCell = (part: 'top' | 'mid' | 'bottom'): React.CSSProperties => ({
    textAlign: 'center',
    // A borda superior tem de existir aqui e ser igual à das colunas vizinhas
    // (mesma cor, mesma espessura) — sem ela a linha do topo tinha um "buraco"
    // no meio e as três colunas pareciam três caixas separadas, não uma só.
    borderTop: part === 'top' ? `1px solid ${FRAME_BORDER}` : undefined,
    borderBottom: part !== 'bottom' ? `1px solid ${ROW_DIVIDER}` : undefined,
  });

  let lastSection: string | null = null;

  return (
    // Sem overflow-x:auto nem minWidth em px — a tabela nunca é mais larga do
    // que o espaço disponível, por isso nunca precisa de scroll horizontal.
    <div>
      <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed' }}>
        <colgroup>
          <col />
          <col style={{ width: VALUE_COL_WIDTH }} />
          <col style={{ width: DELTA_COL_WIDTH }} />
          <col style={{ width: VALUE_COL_WIDTH }} />
        </colgroup>
        <thead>
          <tr>
            <th style={{ fontFamily: 'var(--font-mono)', fontWeight: 500, fontSize: 10, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.08em', textAlign: 'left', padding: '10px 16px', borderBottom: '1px solid rgba(26,26,24,0.08)' }}>
              Descrição
            </th>
            <th style={{ ...panelCell(baselineTone.tint, 'top', 'left'), position: 'relative', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 15, color: baselineTone.accent, padding: '12px 16px' }}>
              <span style={{
                position: 'absolute', top: -11, left: 14, zIndex: 2, whiteSpace: 'nowrap',
                background: 'var(--paper)', border: '1px solid var(--sand-deep)', borderRadius: 999, padding: '3px 12px',
                fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 10, letterSpacing: '0.16em', color: 'var(--stone-soft)',
              }}>
                EM COMPARAÇÃO
              </span>
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 7 }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: baselineTone.accent, flexShrink: 0 }} />
                <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{baseline.name}</span>
              </span>
            </th>
            <th style={{ ...deltaCell('top'), fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 10, letterSpacing: '0.16em', color: 'var(--stone-soft)', padding: '12px 8px' }}>
              Δ DIFERENÇA
            </th>
            <th style={{ ...panelCell(comparedTone.tint, 'top', 'right'), fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 15, color: comparedTone.accent, padding: '12px 16px' }}>
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 7 }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: comparedTone.accent, flexShrink: 0 }} />
                <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{compared.name}</span>
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, idx) => {
            const baseVal = baseline.valueFor(item);
            const cmpVal = compared.valueFor(item);
            const dev = baseVal != null && cmpVal != null ? deviation(baseVal, cmpVal) : null;
            const showSection = item.sectionTitle !== lastSection;
            lastSection = item.sectionTitle;
            return (
              <Fragment key={item.optionId}>
                {showSection && (
                  <tr>
                    <td style={{ padding: '4px 16px 1px', borderTop: idx > 0 ? '1px solid rgba(26,26,24,0.06)' : undefined }}>
                      <span style={sectionLabelStyle}>{item.sectionTitle}</span>
                    </td>
                    <td style={panelCell(baselineTone.tint, 'mid', 'left')} />
                    <td style={deltaCell('mid')} />
                    <td style={panelCell(comparedTone.tint, 'mid', 'right')} />
                  </tr>
                )}
                <tr>
                  <td style={{ padding: '8px 16px', fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--ink)', borderBottom: `1px solid ${ROW_DIVIDER}` }}>{item.name}</td>
                  <td style={{ ...valueStyle, ...panelCell(baselineTone.tint, 'mid', 'left'), borderBottom: `1px solid ${ROW_DIVIDER}` }}>
                    {baseVal == null ? <span style={{ color: 'var(--stone-soft)' }}>—</span> : <Money value={baseVal} />}
                  </td>
                  <td style={{ ...deltaCell('mid'), textAlign: 'left', padding: '8px 8px' }}>
                    {dev ? <DeltaText dev={dev} /> : <span style={{ color: 'var(--stone-soft)' }}>—</span>}
                  </td>
                  <td style={{ ...valueStyle, ...panelCell(comparedTone.tint, 'mid', 'right'), borderBottom: `1px solid ${ROW_DIVIDER}` }}>
                    {cmpVal == null ? <span style={{ color: 'var(--stone-soft)' }}>—</span> : <Money value={cmpVal} />}
                  </td>
                </tr>
              </Fragment>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td style={{ padding: '9px 16px', fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 700, color: 'var(--ink)', borderTop: '2px solid rgba(26,26,24,0.12)' }}>Total</td>
            <td style={{ padding: '9px 16px', textAlign: 'right', overflowWrap: 'anywhere', ...panelCell(baselineTone.tint, 'bottom', 'left'), background: baselineTone.tintStrong }}>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 21, fontWeight: 700, color: baselineTone.totalColor, letterSpacing: '-0.02em' }}>
                <Money value={baseline.total} />
              </span>
            </td>
            <td style={{ ...deltaCell('bottom'), padding: '9px 8px', borderBottom: `1px solid ${FRAME_BORDER}`, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }}>
              <DeltaBadge dev={deviation(baseline.total, compared.total)} />
            </td>
            <td style={{ padding: '9px 16px', textAlign: 'right', overflowWrap: 'anywhere', ...panelCell(comparedTone.tint, 'bottom', 'right'), background: comparedTone.tintStrong }}>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 21, fontWeight: 700, color: comparedTone.totalColor, letterSpacing: '-0.02em' }}>
                <Money value={compared.total} />
              </span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

// ─── Section ────────────────────────────────────────────────────────────────

export default function BudgetComparisonView({ divisionLabel, items, contractorBudgets, onAdd, onEdit, onDelete }: Props) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const interactive = contractorBudgets.length >= 2;

  // Default: Sistema + first-added contractor budget. Kept in sync when budgets
  // are added/removed; a manual choice only survives while it's still valid AND
  // there's an actual choice to make (otherwise the pair is forced).
  useEffect(() => {
    const availableIds = [SYSTEM_ID, ...contractorBudgets.map(cb => cb.id)];
    setSelectedIds(prev => {
      const stillValid = prev.filter(id => availableIds.includes(id));
      if (interactive && stillValid.length === 2) return stillValid;
      return availableIds.slice(0, 2);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contractorBudgets, interactive]);

  const toggleSelect = (id: string) => {
    if (!interactive) return;
    setSelectedIds(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id);
      if (prev.length >= 2) return prev;
      return [...prev, id];
    });
  };

  const baseline = selectedIds[0] ? buildColumn(selectedIds[0], items, contractorBudgets) : null;
  const compared = selectedIds[1] ? buildColumn(selectedIds[1], items, contractorBudgets) : null;

  // Sem orçamentos de empreiteiro ainda não há nada para comparar — a zona de
  // comparação inteira (cartão, tabela, painel lateral) desaparece e só fica
  // o botão para começar.
  if (contractorBudgets.length === 0) {
    return (
      <div style={{ padding: '16px 24px', display: 'flex', justifyContent: 'flex-end' }}>
        <button onClick={onAdd} className="btn btn-primary btn--sm" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <svg width="13" height="13" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 4v16m8-8H4" />
          </svg>
          Adicionar orçamento
        </button>
      </div>
    );
  }

  return (
    // Fundo e traço superior mais marcados que o resto do cartão: esta zona é de
    // leitura/comparação, não de edição — o contraste com a tabela branca acima
    // (onde os valores do sistema são editáveis) é o sinal visual dessa diferença.
    <div style={{ background: 'var(--paper-warm2)', borderTop: '2px solid var(--sand-deep)' }}>
      <div style={{ padding: '20px 24px 4px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{
            width: 32, height: 32, borderRadius: 8, flexShrink: 0,
            background: 'var(--paper)', display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--stone)', boxShadow: '0 1px 2px rgba(26,26,24,0.08)',
          }}>
            <CompareIcon />
          </div>
          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--clay)', textTransform: 'uppercase', letterSpacing: '0.09em', marginBottom: 3, fontWeight: 600 }}>
              Comparação de orçamentos
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 600, color: 'var(--ink)', letterSpacing: '-0.02em' }}>
              {divisionLabel}
            </div>
          </div>
        </div>
        <button onClick={onAdd} className="btn btn-primary btn--sm" style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <svg width="13" height="13" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 4v16m8-8H4" />
          </svg>
          Adicionar orçamento
        </button>
      </div>

      <div style={{ padding: '16px 24px 24px', display: 'flex', gap: 20, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 380px', minWidth: 0, background: 'var(--paper)', borderRadius: 16, padding: '24px 24px 24px 4px' }}>
          {baseline && compared ? (
            <ComparisonTable items={items} baseline={baseline} compared={compared} />
          ) : (
            <div style={{ padding: '32px 24px', textAlign: 'center', color: 'var(--stone-soft)', fontSize: 13 }}>
              Selecione dois orçamentos ao lado para comparar.
            </div>
          )}
        </div>

        <BudgetSidebar
          items={items}
          contractorBudgets={contractorBudgets}
          selectedIds={selectedIds}
          interactive={interactive}
          onToggleSelect={toggleSelect}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      </div>
    </div>
  );
}
