/**
 * BudgetWorkspace.tsx — página de obra redesenhada (direção 1a)
 * ---------------------------------------------------------------------------
 * Componente 100% apresentacional: recebe dados e callbacks, não fala com o
 * Supabase. Pensado para substituir o corpo do `ConsolidatedBudgetView`,
 * mantendo lá a lógica de carregamento/gravação que já existe.
 *
 * Onde colocar:  src/components/Budget/BudgetWorkspace.tsx
 *
 * Ligação mínima dentro do ConsolidatedBudgetView:
 *
 *   <BudgetWorkspace
 *     projectTitle="Renovação T3 · Alvalade"
 *     divisions={divisions}
 *     targetBudget={targetBudget ?? null}
 *     proposals={proposals}
 *     editedItemIds={editedItemIds}
 *     pendingCount={pendingCount}
 *     isSaved={!!activeBudgetId}
 *     onQuantityChange={(w, id, v) => updateItem(w, id, { quantity: v })}
 *     onMaterialChange={(w, id, v) => updateItem(w, id, { materialCost: v })}
 *     onRevertItem={revertItem}
 *     onTargetBudgetChange={setTargetBudget}
 *     onSave={handleSave}
 *     onDiscard={handleDiscard}
 *     onAddDivision={() => onAddDivision(currentProject(), activeBudgetId)}
 *     onPreview={() => onPreview(previewData())}
 *     onBack={onBack}
 *     onAddProposal={openContractorForm}
 *   />
 *
 * Depende de: src/styles/tokens.css (vars) e src/styles/components.css (.btn).
 * Fora isso, só React.
 */

import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MAX_PROJECT_NAME } from '../../utils/projectName';
import type { BudgetItem, BudgetSection, ProjectDivision } from '../../types';

// ─── Tipos públicos ──────────────────────────────────────────────────────────

export interface ContractorProposal {
  id: string;
  /** workType da divisão a que a proposta diz respeito */
  workType: string;
  contractorName: string;
  total: number;
  /** valor recebido por alínea (BudgetItem.id → €); sem entrada = a proposta não inclui */
  itemTotals: Record<string, number>;
  /** "recebido 12 jul · validade 30 dias" */
  meta?: string;
}

export interface BudgetWorkspaceProps {
  projectTitle: string;
  onProjectTitleChange: (title: string) => void;
  divisions: ProjectDivision[];
  targetBudget: number | null;
  proposals?: ContractorProposal[];
  /** ids de alíneas com edição por gravar — desenha o botão de reverter */
  editedItemIds?: string[];
  /** nº de alterações pendentes face à última versão gravada */
  pendingCount?: number;
  /** false enquanto a obra nunca foi gravada na conta do cliente */
  isSaved: boolean;
  isSaving?: boolean;
  onQuantityChange: (workType: string, itemId: string, quantity: number) => void;
  onMaterialChange: (workType: string, itemId: string, materialCost: number) => void;
  onRevertItem: (workType: string, itemId: string) => void;
  onTargetBudgetChange: (value: number) => void;
  onSave: () => void;
  onDiscard: () => void;
  onAddDivision: () => void;
  onPreview: () => void;
  onBack: () => void;
  onAddProposal: (workType: string) => void;
  onEditProposal: (id: string) => void;
  onDeleteProposal: (id: string) => void;
}

// ─── Paleta local (o que não existe em tokens.css) ───────────────────────────

const CLAY = 'var(--clay, #d97742)';
const CLAY_DEEP = 'var(--clay-deep, #bd5f2f)';
const INK = 'var(--ink, #1a1a18)';
const INK_SOFT = 'var(--ink-soft, #2d2c28)';
const STONE = 'var(--stone, #665e54)';
const STONE_SOFT = 'var(--stone-soft, #736a5f)';
const LINE = 'var(--line, rgba(26,26,24,0.12))';
const LINE_2 = 'var(--line-2, rgba(26,26,24,0.22))';
const HAIRLINE = 'rgba(26,26,24,0.05)';
const PAPER_WARM = 'var(--paper-warm, #faf7f2)';
const F_DISPLAY = "var(--font-display, 'Space Grotesk', sans-serif)";
const F_BODY = "var(--font-body, 'Hanken Grotesk', sans-serif)";
const F_MONO = "var(--font-mono, 'Space Mono', monospace)";

/** cores da composição — as mesmas do gráfico de pétalas */
const C_MATERIAL = '#4f6d8c';
const C_LABOR = '#4c7a55';
const C_OVERHEAD = '#8c7a63';
const GREEN = '#3E6647';
const RED = '#B4453A';

/** faixa da tabela quando o preço /un está expandido */
const BAND_HEAD = 'rgba(217,119,66,0.09)';
const BAND_BODY = 'rgba(217,119,66,0.055)';

const CARD_RADIUS = 16;
const PANEL_RADIUS = 28;

// ─── Formatação ──────────────────────────────────────────────────────────────

const grouper = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 0 });
const eur = (n: number) => `${grouper.format(Math.round(n)).replace(/ | /g, ' ')} €`;
const qtyFmt = (n: number) => n.toLocaleString('pt-PT', { maximumFractionDigits: 2 });
const dec2 = (n: number) => n.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const parseNum = (s: string) => {
  const p = parseFloat(String(s).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(p) ? p : 0;
};

/**
 * Convenção partilhada com o BudgetComparisonView:
 * diferença positiva = valor ABAIXO da referência (↓, verde);
 * negativa = acima (↑, vermelho); igual = neutro.
 */
function deviation(baseline: number, value: number) {
  const diff = baseline - value;
  if (Math.abs(diff) < 0.005) return { label: '= igual', pctLabel: 'igual à simulação', color: STONE };
  const pct = baseline > 0 ? Math.abs(diff / baseline) * 100 : 0;
  return {
    label: `${diff > 0 ? '↓' : '↑'} ${eur(Math.abs(diff))}`,
    pctLabel: `${pct.toFixed(1).replace('.', ',')}%`,
    color: diff > 0 ? GREEN : RED,
  };
}

// ─── Decomposição de custo por alínea ────────────────────────────────────────

interface Split { material: number; labor: number; overhead: number }

/** BudgetItem pode ou não trazer o split; quando não traz, cai no `category`
 *  (e por isso nunca tem indiretos — só serve de recurso quando não há `budget.breakdown`). */
const hasSplit = (it: BudgetItem) =>
  it.materialCost != null || it.laborCost != null || it.overheadCost != null;

function itemSplit(it: BudgetItem): Split {
  if (hasSplit(it)) {
    return { material: it.materialCost ?? 0, labor: it.laborCost ?? 0, overhead: it.overheadCost ?? 0 };
  }
  return it.category === 'material'
    ? { material: it.unitPrice, labor: 0, overhead: 0 }
    : { material: 0, labor: it.unitPrice, overhead: 0 };
}

const sectionTotal = (s: BudgetSection) => s.items.reduce((t, it) => t + it.unitPrice * it.quantity, 0);
const divisionTotal = (d: ProjectDivision) =>
  d.budget.sections.reduce((t, s) => t + sectionTotal(s), 0);
const countItems = (d: ProjectDivision) =>
  d.budget.sections.reduce((n, s) => n + s.items.length, 0);

const countPriced = (d: ProjectDivision, o: ContractorProposal) =>
  d.budget.sections.reduce((n, s) => n + s.items.filter(it => o.itemTotals[it.id] != null).length, 0);
const isComplete = (d: ProjectDivision, o: ContractorProposal) => countPriced(d, o) === countItems(d);

/**
 * Composição real (materiais/mão de obra/indiretos) de uma divisão: soma das
 * alíneas, tal como no PDF. Orçamentos antigos sem split por alínea usam
 * `budget.breakdown` escalado à proporção do total atual.
 */
function divisionSplit(division: ProjectDivision): Split {
  const itemsHaveSplit = division.budget.sections.every(s => s.items.every(hasSplit));
  const bd = itemsHaveSplit ? undefined : division.budget.breakdown;
  const originalTotal = bd ? bd.material + bd.labor + bd.overhead : 0;
  if (bd && originalTotal > 0) {
    const scale = divisionTotal(division) / originalTotal;
    return { material: bd.material * scale, labor: bd.labor * scale, overhead: bd.overhead * scale };
  }
  const acc: Split = { material: 0, labor: 0, overhead: 0 };
  division.budget.sections.forEach(s =>
    s.items.forEach(it => {
      const sp = itemSplit(it);
      acc.material += sp.material * it.quantity;
      acc.labor += sp.labor * it.quantity;
      acc.overhead += sp.overhead * it.quantity;
    }),
  );
  return acc;
}

/** Soma materiais/mão de obra/indiretos de todas as divisões — a composição da obra inteira. */
function allSplit(divisions: ProjectDivision[]): Split {
  return divisions.reduce((acc, d) => {
    const sp = divisionSplit(d);
    return { material: acc.material + sp.material, labor: acc.labor + sp.labor, overhead: acc.overhead + sp.overhead };
  }, { material: 0, labor: 0, overhead: 0 });
}

// ─── Página ──────────────────────────────────────────────────────────────────

export default function BudgetWorkspace(props: BudgetWorkspaceProps) {
  const {
    projectTitle, onProjectTitleChange, divisions, targetBudget, proposals = [], editedItemIds = [],
    pendingCount = 0, isSaved, isSaving = false, onTargetBudgetChange, onSave, onDiscard, onAddDivision,
    onPreview, onBack, onAddProposal, onEditProposal, onDeleteProposal,
  } = props;

  const [tab, setTab] = useState<'simulacoes' | 'orcamentos'>('simulacoes');
  const [openDivision, setOpenDivision] = useState<string | null>(null);
  const [showComposition, setShowComposition] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState<string | null>(null);

  const grandTotal = useMemo(() => divisions.reduce((t, d) => t + divisionTotal(d), 0), [divisions]);
  const target = targetBudget ?? 0;
  const targetPct = target > 0 ? (grandTotal / target) * 100 : 0;
  const gaugePct = Math.min(100, targetPct);
  const targetInputRef = useRef<HTMLInputElement>(null);
  const needsSave = !isSaved || pendingCount > 0;
  const margin = deviation(target, grandTotal);
  const overBudget = target > 0 && grandTotal > target;

  return (
    <div style={{ flex: 1, minHeight: '100%', background: 'var(--paper-warm2, #f5f0ea)', fontFamily: F_BODY, display: 'flex', flexDirection: 'column' }}>

      {/* ── Cabeçalho: obra + previsto/budget/margem (visível nos dois separadores) ── */}
      <div className="bw-head" style={{ flexShrink: 0, background: 'var(--paper, #fff)', borderBottom: `1px solid ${LINE}`, padding: '16px 40px 0' }}>
        <div className="bw-head__row" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 40 }}>

          <div className="bw-head__title" style={{ display: 'flex', alignItems: 'flex-start', gap: 14, paddingBottom: 14 }}>
            <button
              onClick={onBack}
              aria-label="Voltar"
              style={{ width: 26, height: 26, border: `1px solid ${LINE}`, borderRadius: 3, background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: 5, flexShrink: 0 }}
            >
              <Icon.ChevronLeft />
            </button>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ font: `400 10px ${F_MONO}`, letterSpacing: '0.14em', textTransform: 'uppercase', color: STONE_SOFT }}>Obra</span>
                <span style={{ font: `400 11px ${F_MONO}`, color: STONE, background: 'var(--paper-warm2, #f4efe6)', borderRadius: 999, padding: '2px 10px', whiteSpace: 'nowrap' }}>
                  {divisions.length} {divisions.length === 1 ? 'divisão' : 'divisões'}
                </span>
              </div>
              <ProjectTitle title={projectTitle} onChange={onProjectTitleChange} />
            </div>
          </div>

          <div className="bw-head__side" style={{ display: 'flex', alignItems: 'stretch', gap: 32, paddingBottom: 14 }}>
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', minWidth: 300 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 16, rowGap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <span style={labelStyle}>Previsto</span>
                  <span style={{ font: `700 27px ${F_DISPLAY}`, letterSpacing: '-0.035em', color: CLAY_DEEP, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{eur(grandTotal)}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 7 }}>
                  <span style={labelStyle}>Budget</span>
                  <input
                    ref={targetInputRef}
                    aria-label="Budget da obra em euros"
                    type="text"
                    inputMode="decimal"
                    value={budgetDraft ?? (target ? grouper.format(target) : '')}
                    placeholder="—"
                    onChange={e => setBudgetDraft(e.target.value)}
                    onBlur={() => {
                      if (budgetDraft != null) onTargetBudgetChange(parseNum(budgetDraft));
                      setBudgetDraft(null);
                    }}
                    style={{
                      width: 96, background: 'transparent', border: 'none', borderBottom: `1px dashed ${LINE_2}`,
                      font: `600 19px ${F_DISPLAY}`, letterSpacing: '-0.02em', color: 'var(--fg-soft, #6f6a61)',
                      textAlign: 'right', padding: '2px 0', outline: 'none', fontVariantNumeric: 'tabular-nums',
                    }}
                  />
                  <span style={{ font: `500 15px ${F_DISPLAY}`, color: 'var(--fg-soft, #6f6a61)' }}>€</span>
                </div>
              </div>

              <div style={{ marginTop: 9, height: 6, background: 'var(--sand, #eae4dc)', borderRadius: 3, position: 'relative', overflow: 'hidden' }}>
                <div style={{ position: 'absolute', inset: '0 auto 0 0', width: `${gaugePct}%`, background: overBudget ? RED : GREEN, borderRadius: 3 }} />
              </div>

              <div style={{ marginTop: 7, display: 'flex', alignItems: 'center', gap: 6 }}>
                {target > 0 ? (
                  <>
                    <span style={{ font: `500 13px ${F_BODY}`, color: margin.color }}>
                      {margin.label} {overBudget ? 'acima do budget' : grandTotal === target ? 'ao budget' : 'de margem'}
                    </span>
                    <span style={{ font: `400 13px ${F_BODY}`, color: STONE }}>· {Math.round(targetPct)}% do budget</span>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => targetInputRef.current?.focus()}
                    style={{ font: `500 13px ${F_BODY}`, color: 'var(--fg-soft, #2d2c28)', background: 'none', border: 'none', padding: 0, cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3 }}
                  >
                    Defina um budget para ver a margem
                  </button>
                )}
              </div>
            </div>

            <div className="bw-head__rule" style={{ width: 1, background: LINE }} />

            <div className="bw-head__actions" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', gap: 9 }}>
              {needsSave ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 7, font: `500 13px ${F_BODY}`, color: CLAY_DEEP, whiteSpace: 'nowrap' }}>
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: CLAY, flexShrink: 0 }} />
                    {!isSaved
                      ? 'Ainda não guardado'
                      : `${pendingCount} ${pendingCount === 1 ? 'alteração por guardar' : 'alterações por guardar'}`}
                  </span>
                  <button className="btn btn-primary btn--sm" onClick={onSave} disabled={isSaving}>
                    {isSaving ? 'A guardar…' : isSaved ? 'Guardar' : 'Guardar orçamento'}
                  </button>
                  {pendingCount > 0 && (
                    <button className="btn btn-ghost btn--sm" onClick={onDiscard} disabled={isSaving}>Descartar</button>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, font: `400 13px ${F_BODY}`, color: STONE }}>
                  <Icon.Check />
                  Tudo guardado
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button className={`btn ${needsSave ? 'btn-secondary' : 'btn-primary'} btn--sm`} onClick={onAddDivision} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Icon.Plus />
                  Adicionar divisão
                </button>
                <button className="btn btn-secondary btn--sm" onClick={onPreview} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Icon.Eye />
                  Pré-visualizar
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* separadores — debaixo do contexto partilhado */}
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, marginTop: 2 }}>
          <TabButton active={tab === 'simulacoes'} onClick={() => setTab('simulacoes')} label="Simulação" />
          <TabButton
            active={tab === 'orcamentos'}
            onClick={() => setTab('orcamentos')}
            label="Orçamentos de empreiteiros"
            badge={proposals.length}
            style={{ marginLeft: 20 }}
          />
        </div>
      </div>

      {/* ── Corpo ── */}
      <div className="bw-body" style={{ flex: 1, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 300px', gap: 24, padding: '20px 40px 32px', alignItems: 'start' }}>
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {tab === 'simulacoes' ? (
            <SimulationTab
              divisions={divisions}
              openDivision={openDivision}
              onToggleDivision={k => setOpenDivision(prev => (prev === k ? null : k))}
              showComposition={showComposition}
              onToggleComposition={() => setShowComposition(v => !v)}
              editedItemIds={editedItemIds}
              onQuantityChange={props.onQuantityChange}
              onMaterialChange={props.onMaterialChange}
              onRevertItem={props.onRevertItem}
              onAddDivision={onAddDivision}
              onGoToProposals={() => setTab('orcamentos')}
              proposals={proposals}
            />
          ) : (
            <ProposalsTab
              divisions={divisions}
              proposals={proposals}
              targetBudget={target}
              simulationTotal={grandTotal}
              onAddProposal={onAddProposal}
              onEditProposal={onEditProposal}
              onDeleteProposal={onDeleteProposal}
            />
          )}
        </div>

        <DistributionCard divisions={divisions} grandTotal={grandTotal} />
      </div>
    </div>
  );
}

// ─── Separador: Simulação ────────────────────────────────────────────────────

interface SimulationTabProps {
  divisions: ProjectDivision[];
  openDivision: string | null;
  onToggleDivision: (workType: string) => void;
  showComposition: boolean;
  onToggleComposition: () => void;
  editedItemIds: string[];
  onQuantityChange: BudgetWorkspaceProps['onQuantityChange'];
  onMaterialChange: BudgetWorkspaceProps['onMaterialChange'];
  onRevertItem: BudgetWorkspaceProps['onRevertItem'];
  onAddDivision: () => void;
  onGoToProposals: () => void;
  proposals: ContractorProposal[];
}

function SimulationTab(p: SimulationTabProps) {
  /**
   * 8 colunas fixas; as 3 do meio só existem com o preço /un expandido e
   * formam uma faixa laranja contínua (cabeçalho mais saturado, corpo ténue).
   */
  const gridCols = p.showComposition
    ? 'minmax(0,1fr) 76px 46px 104px 104px 96px 104px 116px 28px'
    : 'minmax(0,1fr) 84px 52px 128px 132px 30px';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {p.divisions.map((d, di) => {
        const isOpen = p.openDivision === d.workType;
        const total = divisionTotal(d);
        const split = divisionSplit(d);
        const nProposals = p.proposals.filter(x => x.workType === d.workType).length;

        return (
          <div key={d.workType} style={{ background: 'var(--paper, #fff)', border: `1px solid ${LINE}`, borderRadius: CARD_RADIUS, overflow: 'hidden' }}>
            <button
              onClick={() => p.onToggleDivision(d.workType)}
              className="bw-div"
              style={{ width: '100%', display: 'grid', gridTemplateColumns: 'auto minmax(0,1fr) auto auto', alignItems: 'center', gap: 16, padding: '15px 24px', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}
            >
              <div style={{ width: 30, height: 30, borderRadius: 8, background: CLAY, display: 'flex', alignItems: 'center', justifyContent: 'center', font: `700 12px ${F_MONO}`, color: '#fff' }}>{di + 1}</div>
              <div style={{ minWidth: 0 }}>
                <div style={{ font: `600 18px/1.1 ${F_DISPLAY}`, letterSpacing: '-0.025em', color: INK }}>{d.label}</div>
                <div style={{ marginTop: 4, font: `400 11px ${F_MONO}`, color: STONE_SOFT }}>{countItems(d)} alíneas</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ ...labelStyle, color: STONE_SOFT }}>Subtotal</div>
                <div style={{ marginTop: 3, font: `700 20px ${F_DISPLAY}`, letterSpacing: '-0.03em', color: CLAY_DEEP, fontVariantNumeric: 'tabular-nums' }}>{eur(total)}</div>
              </div>
              <span style={{ display: 'flex', transform: `rotate(${isOpen ? 180 : 0}deg)`, transition: 'transform 0.18s ease' }}>
                <Icon.ChevronDown />
              </span>
            </button>

            {isOpen && (
              <div style={{ borderTop: `1px solid ${LINE}` }}>
                {/* cabeçalho da tabela */}
                <div className="bw-thead" style={{ display: 'grid', gridTemplateColumns: gridCols, alignItems: 'center', padding: '8px 24px', background: PAPER_WARM, borderBottom: `1px solid rgba(26,26,24,0.08)`, font: `400 10px/1.3 ${F_MONO}`, letterSpacing: '0.1em', textTransform: 'uppercase', color: STONE }}>
                  <div>Descrição</div>
                  <div style={{ textAlign: 'right', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 5 }}><Icon.Pencil /> Quant.</div>
                  <div style={{ textAlign: 'center' }}>Un.</div>
                  {p.showComposition && (
                    <>
                      <div style={{ ...bandHead, paddingLeft: 8, color: C_MATERIAL }}><Icon.Pencil /> Material /un</div>
                      <div style={{ ...bandHead, color: '#3e6647' }}>Mão de obra /un</div>
                      <div style={{ ...bandHead, paddingRight: 8, color: '#75634e' }}>Indiretos /un</div>
                    </>
                  )}
                  <button
                    onClick={p.onToggleComposition}
                    title={p.showComposition ? 'Fechar a decomposição do preço' : 'Ver como o preço /un é composto'}
                    style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 7, font: `400 10px ${F_MONO}`, letterSpacing: '0.1em', textTransform: 'uppercase', color: CLAY_DEEP }}
                  >
                    <span className="bw-wide">Preço /un</span>
                    <span className="bw-narrow">{p.showComposition ? 'Esconder composição do preço' : 'Ver composição do preço'}</span>
                    <span style={{ width: 17, height: 17, borderRadius: 5, flexShrink: 0, background: CLAY, boxShadow: '0 1px 2px rgba(189,95,47,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {p.showComposition ? <Icon.Minus /> : <Icon.PlusSmall />}
                    </span>
                  </button>
                  <div style={{ textAlign: 'right' }}>Preço total</div>
                  <div />
                </div>

                {d.budget.sections.map(section => (
                  <div key={section.title}>
                    {/* título de secção — a faixa laranja não parte aqui */}
                    <div className="bw-sec" style={{ display: 'grid', gridTemplateColumns: gridCols, alignItems: 'center', padding: '15px 24px 7px' }}>
                      <div className="bw-sec__keep" style={{ font: `400 10px ${F_MONO}`, letterSpacing: '0.13em', textTransform: 'uppercase', color: STONE_SOFT, paddingLeft: 10, borderLeft: `2px solid ${LINE}` }}>{section.title}</div>
                      <div /><div />
                      {p.showComposition && (
                        <>
                          <div style={bandFill} /><div style={bandFill} /><div style={bandFill} />
                        </>
                      )}
                      <div />
                      <div className="bw-sec__keep" style={{ textAlign: 'right', font: `400 11px ${F_MONO}`, color: STONE_SOFT, fontVariantNumeric: 'tabular-nums' }}>{eur(sectionTotal(section))}</div>
                      <div />
                    </div>

                    {section.items.map(item => {
                      const sp = itemSplit(item);
                      const edited = p.editedItemIds.includes(item.id);
                      return (
                        <div
                          key={item.id}
                          className="bw-item"
                          style={{ display: 'grid', gridTemplateColumns: gridCols, alignItems: 'center', minHeight: 42, padding: '0 24px', borderBottom: `1px solid ${HAIRLINE}`, background: edited ? 'rgba(217,119,66,0.04)' : 'transparent' }}
                        >
                          <div className="bw-item__name" style={{ font: `400 14px/1.35 ${F_BODY}`, color: INK_SOFT, padding: '9px 14px 9px 0', textWrap: 'pretty' as never }}>{item.name}</div>

                          <div className="bw-item__qty" style={{ padding: '3px 0' }}>
                            <CellInput
                              value={qtyFmt(item.quantity)}
                              edited={edited}
                              onCommit={v => p.onQuantityChange(d.workType, item.id, parseNum(v))}
                            />
                          </div>

                          <div className="bw-item__un" style={{ textAlign: 'center', font: `400 11px ${F_MONO}`, color: STONE_SOFT }}>{item.unit}</div>

                          {p.showComposition && (
                            <>
                              <div className="bw-item__part" data-label="Material /un" style={{ ...bandCell, paddingLeft: 8 }}>
                                <CellInput
                                  value={dec2(sp.material)}
                                  edited={edited}
                                  onCommit={v => p.onMaterialChange(d.workType, item.id, parseNum(v))}
                                />
                              </div>
                              <div className="bw-item__part" data-label="M. de obra /un" style={{ ...bandCell, justifyContent: 'flex-end', font: `400 12px ${F_MONO}`, color: STONE, fontVariantNumeric: 'tabular-nums' }}>{dec2(sp.labor)}</div>
                              <div className="bw-item__part" data-label="Indiretos /un" style={{ ...bandCell, paddingRight: 8, justifyContent: 'flex-end', font: `400 12px ${F_MONO}`, color: STONE, fontVariantNumeric: 'tabular-nums' }}>{dec2(sp.overhead)}</div>
                            </>
                          )}

                          <div className="bw-item__unit" style={{ textAlign: 'right', font: `600 13px ${F_MONO}`, color: 'var(--fg-soft, #6f6a61)', fontVariantNumeric: 'tabular-nums' }}>{dec2(item.unitPrice)}</div>
                          <div className="bw-item__total" style={{ textAlign: 'right', font: `700 13px ${F_MONO}`, color: INK, fontVariantNumeric: 'tabular-nums' }}>{eur(item.unitPrice * item.quantity)}</div>

                          <div className="bw-item__undo" style={{ display: 'flex', justifyContent: 'flex-end' }}>
                            {edited && (
                              <button
                                onClick={() => p.onRevertItem(d.workType, item.id)}
                                title="Reverter ao valor Pato + Bravo"
                                style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 4, display: 'flex', color: STONE_SOFT }}
                              >
                                <Icon.Revert />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}

                {/* composição — uma vez por divisão, nas cores do gráfico */}
                <div className="bw-stack" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24, padding: '14px 24px', background: PAPER_WARM, borderTop: '1px solid rgba(26,26,24,0.08)' }}>
                  <div className="bw-swatches" style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                    <span style={{ ...labelStyle, color: STONE_SOFT }}>Composição</span>
                    <Swatch color={C_MATERIAL} label="Materiais" value={eur(split.material)} />
                    <Swatch color={C_LABOR} label="Mão de obra" value={eur(split.labor)} />
                    <Swatch color={C_OVERHEAD} label="Indiretos" value={eur(split.overhead)} />
                  </div>
                  <button
                    onClick={p.onGoToProposals}
                    style={{ border: 'none', background: 'transparent', cursor: 'pointer', font: `500 13px ${F_BODY}`, color: CLAY_DEEP, display: 'flex', alignItems: 'center', gap: 6, padding: 0 }}
                  >
                    {nProposals > 0
                      ? `${nProposals} ${nProposals === 1 ? 'proposta recebida' : 'propostas recebidas'}`
                      : 'Ainda sem propostas'}
                    <Icon.ArrowRight />
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}

      <div className="bw-stack" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, padding: '18px 26px', border: `1px dashed ${LINE_2}`, borderRadius: CARD_RADIUS, background: 'rgba(255,255,255,0.5)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Icon.Plus color={STONE} />
          <span style={{ font: `400 14px ${F_BODY}`, color: 'var(--fg-soft, #6f6a61)' }}>Falta alguma divisão nesta obra?</span>
        </div>
        <button className="btn btn-primary" onClick={p.onAddDivision} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <Icon.Plus />
          Adicionar divisão
        </button>
      </div>
    </div>
  );
}

// ─── Separador: Orçamentos ───────────────────────────────────────────────────

interface ProposalsTabProps {
  divisions: ProjectDivision[];
  proposals: ContractorProposal[];
  targetBudget: number;
  simulationTotal: number;
  onAddProposal: (workType: string) => void;
  onEditProposal: (id: string) => void;
  onDeleteProposal: (id: string) => void;
}

function ProposalsTab(p: ProposalsTabProps) {
  const [comparison, setComparison] = useState<{ workType: string; a: string; b: string } | null>(null);
  // Posição do menu "mais opções" em coordenadas de ecrã (não relativas à linha) —
  // o menu é desenhado num portal para `body`, para não ficar cortado pelo
  // `overflow: hidden` do cartão da divisão (usado para arredondar os cantos).
  const [menuAnchor, setMenuAnchor] = useState<{ id: string; top: number; right: number } | null>(null);

  /** melhor combinação: proposta completa mais baixa por divisão, simulação onde não há */
  const best = p.divisions.reduce((t, d) => {
    const offers = p.proposals.filter(x => x.workType === d.workType && isComplete(d, x));
    const cheapest = offers.length ? Math.min(...offers.map(o => o.total)) : divisionTotal(d);
    return t + Math.min(cheapest, divisionTotal(d));
  }, 0);
  const vsSim = deviation(p.simulationTotal, best);
  const vsBudget = p.targetBudget > 0
    ? `${best <= p.targetBudget ? 'dentro' : 'acima'} do budget de ${eur(p.targetBudget)}`
    : 'sem budget definido';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="bw-stack" style={{ background: INK, borderRadius: CARD_RADIUS, padding: '22px 26px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 32 }}>
        <div>
          <div style={{ font: `400 10px ${F_MONO}`, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)' }}>Melhor combinação de propostas</div>
          <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '4px 14px' }}>
            <span style={{ font: `700 30px ${F_DISPLAY}`, letterSpacing: '-0.035em', color: '#fff', fontVariantNumeric: 'tabular-nums' }}>{eur(best)}</span>
            <span style={{ font: `500 14px ${F_BODY}`, color: vsSim.color === STONE ? 'rgba(255,255,255,0.6)' : vsSim.color }}>{vsSim.label} vs. simulação</span>
            <span style={{ font: `400 14px ${F_BODY}`, color: 'rgba(255,255,255,0.6)' }}>· {vsBudget}</span>
          </div>
        </div>
        <p style={{ margin: 0, maxWidth: 300, font: `400 13px/1.5 ${F_BODY}`, color: 'rgba(255,255,255,0.6)', textWrap: 'pretty' as never }}>
          A proposta completa mais baixa de cada divisão. Onde ainda não há, entra o valor da simulação Pato + Bravo.
        </p>
      </div>

      {p.divisions.map((d, di) => {
        const offers = p.proposals.filter(x => x.workType === d.workType);
        const simTotal = divisionTotal(d);
        const complete = offers.filter(o => isComplete(d, o));
        const cheapest = complete.length >= 2 ? Math.min(...complete.map(o => o.total)) : null;
        const open = comparison?.workType === d.workType ? comparison : null;

        return (
          <div key={d.workType} style={{ background: 'var(--paper, #fff)', border: `1px solid ${LINE}`, borderRadius: CARD_RADIUS, overflow: 'hidden' }}>
            <div className="bw-div" style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0,1fr) auto', alignItems: 'center', gap: 16, padding: '15px 24px', borderBottom: `1px solid ${LINE}` }}>
              <div style={{ width: 30, height: 30, borderRadius: 8, background: CLAY, display: 'flex', alignItems: 'center', justifyContent: 'center', font: `700 12px ${F_MONO}`, color: '#fff' }}>{di + 1}</div>
              <div>
                <div style={{ font: `600 18px/1.1 ${F_DISPLAY}`, letterSpacing: '-0.025em', color: INK }}>{d.label}</div>
                <div style={{ marginTop: 4, font: `400 11px ${F_MONO}`, color: STONE_SOFT }}>
                  {offers.length === 0 ? 'sem propostas' : `${offers.length} ${offers.length === 1 ? 'proposta' : 'propostas'}`}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ ...labelStyle, color: STONE_SOFT }}>Simulação Pato + Bravo</div>
                <div style={{ marginTop: 3, font: `600 19px ${F_DISPLAY}`, letterSpacing: '-0.03em', color: STONE, fontVariantNumeric: 'tabular-nums' }}>{eur(simTotal)}</div>
              </div>
            </div>

            {offers.map(o => {
              const dv = deviation(simTotal, o.total);
              const nItems = countItems(d);
              const nPriced = countPriced(d, o);
              const isBest = cheapest != null && nPriced === nItems && o.total === cheapest && o.total < simTotal;
              return (
                <div key={o.id} className="bw-offer" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 150px 170px auto', alignItems: 'center', gap: 16, padding: '14px 24px', borderBottom: `1px solid ${HAIRLINE}`, background: isBest ? 'rgba(76,122,85,0.05)' : 'transparent' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                    <span style={{ width: 28, height: 28, borderRadius: 3, background: STONE, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', font: `700 11px ${F_MONO}`, flexShrink: 0 }}>{initials(o.contractorName)}</span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ font: `600 15px ${F_BODY}`, color: INK }}>{o.contractorName}</div>
                      {o.meta && <div style={{ marginTop: 2, font: `400 11px ${F_MONO}`, color: STONE_SOFT }}>{o.meta}</div>}
                      {nPriced < nItems && (
                        <div style={{ marginTop: 2, font: `500 12px ${F_BODY}`, color: CLAY_DEEP }}>Só tem preço em {nPriced} de {nItems} alíneas</div>
                      )}
                    </div>
                    {isBest && (
                      <span style={{ font: `500 11px ${F_MONO}`, letterSpacing: '0.06em', textTransform: 'uppercase', color: GREEN, background: 'rgba(76,122,85,0.12)', borderRadius: 3, padding: '3px 8px', flexShrink: 0 }}>mais baixa</span>
                    )}
                  </div>
                  <div style={{ textAlign: 'right', font: `700 19px ${F_DISPLAY}`, letterSpacing: '-0.03em', color: INK, fontVariantNumeric: 'tabular-nums' }}>{eur(o.total)}</div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ font: `600 14px ${F_BODY}`, color: dv.color, fontVariantNumeric: 'tabular-nums' }}>{dv.label}</div>
                    <div style={{ marginTop: 2, font: `400 11px ${F_MONO}`, color: STONE_SOFT }}>{dv.pctLabel} vs. simulação</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <button
                      className="btn btn-secondary btn--sm"
                      onClick={() => {
                        const other = offers.find(x => x.id !== o.id);
                        setComparison({ workType: d.workType, a: o.id, b: other?.id ?? SIM_KEY });
                      }}
                    >
                      Comparar alíneas
                    </button>
                    <button
                      onClick={e => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setMenuAnchor(cur => (cur?.id === o.id ? null : { id: o.id, top: rect.bottom + 6, right: window.innerWidth - rect.right }));
                      }}
                      title="Mais opções"
                      style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 6, display: 'flex', color: STONE_SOFT }}
                    >
                      <Icon.More />
                    </button>
                  </div>
                </div>
              );
            })}

            {offers.length === 0 && (
              <div className="bw-stack" style={{ margin: '16px 24px', padding: 20, border: `1px dashed ${LINE_2}`, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24, background: PAPER_WARM }}>
                <p style={{ margin: 0, maxWidth: 420, font: `400 14px/1.5 ${F_BODY}`, color: 'var(--fg-soft, #6f6a61)', textWrap: 'pretty' as never }}>
                  Ainda sem propostas. Adicione o orçamento de um empreiteiro para o comparar, alínea a alínea, com os <strong style={{ fontWeight: 600, color: INK_SOFT }}>{eur(simTotal)}</strong> da simulação.
                </p>
                <button className="btn btn-primary btn--sm" onClick={() => p.onAddProposal(d.workType)} style={{ flexShrink: 0 }}>Adicionar proposta</button>
              </div>
            )}

            {open && (
              <LineItemComparison
                division={d}
                offers={offers}
                selection={open}
                onSelect={(side, key) => setComparison(c => (c ? { ...c, [side]: key, ...(c[side === 'a' ? 'b' : 'a'] === key ? { [side === 'a' ? 'b' : 'a']: c[side] } : {}) } : c))}
                onClose={() => setComparison(null)}
              />
            )}

            {offers.length > 0 && (
              <button
                onClick={() => p.onAddProposal(d.workType)}
                style={{ width: '100%', border: 'none', background: 'transparent', cursor: 'pointer', padding: '13px 24px', display: 'flex', alignItems: 'center', gap: 8, font: `600 13px ${F_DISPLAY}`, letterSpacing: '-0.01em', color: STONE }}
              >
                <Icon.Plus color={CLAY} />
                Adicionar outra proposta
              </button>
            )}
          </div>
        );
      })}

      {menuAnchor && createPortal(
        <>
          <div onClick={() => setMenuAnchor(null)} style={{ position: 'fixed', inset: 0, zIndex: 200 }} />
          <div style={{ position: 'fixed', top: menuAnchor.top, right: menuAnchor.right, background: 'var(--paper, #fff)', border: `1px solid ${LINE}`, borderRadius: 10, boxShadow: '0 14px 32px -10px rgba(26,26,24,0.25)', overflow: 'hidden', minWidth: 172, zIndex: 201 }}>
            <button
              onClick={() => { const id = menuAnchor.id; setMenuAnchor(null); p.onEditProposal(id); }}
              style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 9, padding: '10px 14px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left', font: `500 13px ${F_BODY}`, color: INK_SOFT }}
            >
              <Icon.Edit /> Editar orçamento
            </button>
            <button
              onClick={() => { const id = menuAnchor.id; setMenuAnchor(null); p.onDeleteProposal(id); }}
              style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 9, padding: '10px 14px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left', font: `500 13px ${F_BODY}`, color: RED, borderTop: `1px solid ${HAIRLINE}` }}
            >
              <Icon.Trash /> Eliminar orçamento
            </button>
          </div>
        </>,
        document.body,
      )}
    </div>
  );
}

// ─── Comparação alínea a alínea ──────────────────────────────────────────────

const SIM_KEY = '__simulacao';

interface ComparisonProps {
  division: ProjectDivision;
  offers: ContractorProposal[];
  selection: { workType: string; a: string; b: string };
  onSelect: (side: 'a' | 'b', key: string) => void;
  onClose: () => void;
}

export function LineItemComparison({ division, offers, selection, onSelect, onClose }: ComparisonProps) {
  const options = [
    ...offers.map(o => ({ key: o.id, label: o.contractorName, initials: initials(o.contractorName) })),
    { key: SIM_KEY, label: 'Simulação Pato + Bravo', initials: 'PB' },
  ];
  const pick = (k: string) => options.find(o => o.key === k) ?? options[0];
  const A = pick(selection.a);
  const B = pick(selection.b) === A ? options[options.length - 1] : pick(selection.b);

  const valuesOf = (key: string): Record<string, number | null> => {
    if (key === SIM_KEY) {
      const m: Record<string, number> = {};
      division.budget.sections.forEach(s => s.items.forEach(it => { m[it.id] = it.unitPrice * it.quantity; }));
      return m;
    }
    return offers.find(o => o.id === key)?.itemTotals ?? {};
  };

  const mA = valuesOf(A.key);
  const mB = valuesOf(B.key);

  let totalA = 0, totalB = 0, winsA = 0, winsB = 0, gaps = 0;
  const rows = division.budget.sections.map(s => ({
    title: s.title,
    items: s.items.map(it => {
      const va = mA[it.id] ?? null;
      const vb = mB[it.id] ?? null;
      if (va != null) totalA += va;
      if (vb != null) totalB += vb;
      const both = va != null && vb != null;
      let diffLabel = '', diffColor: string = STONE, tag = '';
      if (both) {
        const diff = (va as number) - (vb as number);
        if (Math.abs(diff) < 0.5) diffLabel = 'igual';
        else {
          diffLabel = `− ${eur(Math.abs(diff))}`;
          diffColor = GREEN;
          tag = diff > 0 ? B.initials : A.initials;
          if (diff > 0) winsB++; else winsA++;
        }
      } else {
        gaps++;
        diffLabel = `só ${va != null ? A.initials : B.initials}`;
      }
      return { item: it, va, vb, both, diffLabel, diffColor, tag };
    }),
  }));

  const cmpGrid = 'minmax(0,1fr) 62px 118px 118px 132px';
  const totalDiff = Math.abs(totalA - totalB) < 0.5
    ? 'totais iguais'
    : `${eur(Math.abs(totalA - totalB))} de diferença`;

  return (
    <div className="bw-cmp" style={{ background: PAPER_WARM, borderTop: `1px solid ${LINE}`, padding: '20px 24px 22px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 24 }}>
        <div>
          <div style={{ ...labelStyle, color: STONE_SOFT, letterSpacing: '0.14em' }}>Comparação alínea a alínea</div>
          <div style={{ marginTop: 7, display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ font: `600 17px ${F_DISPLAY}`, letterSpacing: '-0.025em', color: INK }}>{A.label} vs. {B.label}</span>
            <span style={{ font: `400 13px ${F_BODY}`, color: 'var(--fg-soft, #6f6a61)' }}>
              {A.initials} mais baixa em {winsA} {winsA === 1 ? 'alínea' : 'alíneas'} · {B.initials} em {winsB}
            </span>
          </div>
        </div>
        <button onClick={onClose} title="Fechar comparação" style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 5, display: 'flex', color: CLAY, flexShrink: 0 }}>
          <Icon.Close />
        </button>
      </div>

      <div style={{ marginTop: 14, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 18 }}>
        {(['a', 'b'] as const).map(side => {
          const current = side === 'a' ? A : B;
          return (
            <div key={side} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <span style={{ ...labelStyle, color: STONE_SOFT }}>Coluna {side.toUpperCase()}</span>
              {options.map(o => {
                const on = o.key === current.key;
                return (
                  <button
                    key={o.key}
                    onClick={() => onSelect(side, o.key)}
                    style={{
                      border: 'none', cursor: 'pointer', borderRadius: 3, padding: '6px 12px',
                      background: on ? INK : 'transparent', color: on ? '#fff' : 'var(--fg-soft, #6f6a61)',
                      boxShadow: `inset 0 0 0 1.5px ${on ? INK : LINE_2}`,
                      font: `600 12px ${F_DISPLAY}`, letterSpacing: '-0.01em',
                    }}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      <div style={{ marginTop: 16, background: 'var(--paper, #fff)', border: `1px solid ${LINE}`, borderRadius: CARD_RADIUS, overflow: 'hidden' }}>
        <div className="bw-cmp__row bw-cmp__row--head" style={{ display: 'grid', gridTemplateColumns: cmpGrid, gap: 14, padding: '11px 18px', borderBottom: `1px solid ${LINE}`, font: `400 10px ${F_MONO}`, letterSpacing: '0.12em', textTransform: 'uppercase', color: STONE_SOFT }}>
          <div>Alínea</div>
          <div style={{ textAlign: 'right' }}>Quant</div>
          <div style={{ textAlign: 'right', color: 'var(--fg-soft, #6f6a61)' }}>{A.initials}</div>
          <div style={{ textAlign: 'right', color: 'var(--fg-soft, #6f6a61)' }}>{B.initials}</div>
          <div style={{ textAlign: 'right' }}>Diferença</div>
        </div>

        {rows.map(section => (
          <div key={section.title}>
            <div style={{ padding: '13px 18px 6px', font: `400 10px ${F_MONO}`, letterSpacing: '0.13em', textTransform: 'uppercase', color: STONE_SOFT }}>{section.title}</div>
            {section.items.map(r => (
              <div key={r.item.id} className="bw-cmp__row" style={{ display: 'grid', gridTemplateColumns: cmpGrid, gap: 14, alignItems: 'center', padding: '8px 18px', borderBottom: `1px solid ${HAIRLINE}` }}>
                <div style={{ minWidth: 0, font: `400 14px ${F_BODY}`, color: INK_SOFT, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.item.name}</div>
                <div style={{ textAlign: 'right', font: `400 12px ${F_MONO}`, color: STONE_SOFT, fontVariantNumeric: 'tabular-nums' }}>{qtyFmt(r.item.quantity)} {r.item.unit}</div>
                <div style={{ ...cmpCell, background: r.both && (r.va as number) < (r.vb as number) ? 'rgba(76,122,85,0.10)' : 'transparent', color: r.va == null ? STONE_SOFT : INK }}>
                  {r.va == null ? 'não inclui' : eur(r.va)}
                </div>
                <div style={{ ...cmpCell, background: r.both && (r.vb as number) < (r.va as number) ? 'rgba(76,122,85,0.10)' : 'transparent', color: r.vb == null ? STONE_SOFT : INK }}>
                  {r.vb == null ? 'não inclui' : eur(r.vb)}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 7, font: `500 12px ${F_MONO}`, color: r.diffColor, fontVariantNumeric: 'tabular-nums' }}>
                  {r.diffLabel}
                  {r.tag && (
                    <span style={{ font: `500 10px ${F_MONO}`, letterSpacing: '0.06em', color: GREEN, background: 'rgba(76,122,85,0.12)', borderRadius: 3, padding: '2px 6px' }}>{r.tag}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        ))}

        <div className="bw-cmp__row" style={{ display: 'grid', gridTemplateColumns: cmpGrid, gap: 14, alignItems: 'center', padding: '14px 18px', background: INK }}>
          <div style={{ font: `600 13px ${F_DISPLAY}`, letterSpacing: '-0.01em', color: '#fff' }}>Total da divisão</div>
          <div />
          <div style={{ textAlign: 'right', font: `700 15px ${F_DISPLAY}`, letterSpacing: '-0.02em', color: '#fff', fontVariantNumeric: 'tabular-nums' }}>{eur(totalA)}</div>
          <div style={{ textAlign: 'right', font: `700 15px ${F_DISPLAY}`, letterSpacing: '-0.02em', color: '#fff', fontVariantNumeric: 'tabular-nums' }}>{eur(totalB)}</div>
          <div style={{ textAlign: 'right', font: `500 12px ${F_MONO}`, color: 'rgba(255,255,255,0.72)', fontVariantNumeric: 'tabular-nums' }}>{totalDiff}</div>
        </div>
      </div>

      {gaps > 0 && (
        <div style={{ marginTop: 11, display: 'flex', alignItems: 'center', gap: 8, font: `400 13px ${F_BODY}`, color: 'var(--fg-soft, #6f6a61)' }}>
          <Icon.Alert />
          {gaps} {gaps === 1 ? 'alínea não está' : 'alíneas não estão'} nos dois lados — confirme o âmbito antes de decidir.
        </div>
      )}
    </div>
  );
}

// ─── Card lateral: distribuição (materiais / mão de obra / indiretos) ────────
// Mesma composição do gráfico original: 3 fatias fixas, nunca uma por divisão.

type PetalIconName = 'box' | 'tool' | 'dots';

function PetalIcon({ icon, size = 23 }: { icon: PetalIconName; size?: number }) {
  const common = {
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
    stroke: '#fff', strokeWidth: 2.2,
    strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const,
  };
  if (icon === 'box') {
    return (
      <svg {...common}>
        <path d="M21 8l-9-5-9 5v8l9 5 9-5V8z" />
        <path d="M3 8l9 5 9-5" />
        <path d="M12 13v8" />
      </svg>
    );
  }
  if (icon === 'tool') {
    return (
      <svg {...common}>
        <path d="M14.7 6.3a4 4 0 0 0-5.2 5.2L4 17l3 3 5.5-5.5a4 4 0 0 0 5.2-5.2l-2.4 2.4-2.1-.6-.6-2.1 2.4-2.4z" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="6" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="12" cy="18" r="1.4" />
      <path d="M16 6h3M16 12h3M16 18h3M5 6h3M5 12h3M5 18h3" />
    </svg>
  );
}

/** Pontos (pct → altura em px) tal como no gráfico original — não há fórmula
 *  fechada, são valores fixados a olho (7%→112, 24%→138, 69%→170); interpola-se
 *  linearmente entre eles e extrapola-se com o mesmo declive nas pontas. */
const PETAL_H_POINTS: [number, number][] = [[7, 112], [24, 138], [69, 170]];
function petalHeightPx(pct: number) {
  const pts = PETAL_H_POINTS;
  if (pct <= pts[0][0]) {
    const [x0, y0] = pts[0], [x1, y1] = pts[1];
    return y0 + ((y1 - y0) / (x1 - x0)) * (pct - x0);
  }
  if (pct >= pts[pts.length - 1][0]) {
    const [x0, y0] = pts[pts.length - 2], [x1, y1] = pts[pts.length - 1];
    return y1 + ((y1 - y0) / (x1 - x0)) * (pct - x1);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    if (pct >= x0 && pct <= x1) return y0 + ((y1 - y0) / (x1 - x0)) * (pct - x0);
  }
  return pts[0][1];
}

function DistributionCard({ divisions, grandTotal }: { divisions: ProjectDivision[]; grandTotal: number }) {
  const split = allSplit(divisions);
  const pctOf = (v: number) => (grandTotal > 0 ? (v / grandTotal) * 100 : 0);
  const legend = [
    { key: 'material', label: 'Materiais', icon: 'box' as const, value: split.material, pct: pctOf(split.material), g1: '#7690AC', g2: '#47637F', dot: C_MATERIAL },
    { key: 'labor', label: 'Mão de obra', icon: 'tool' as const, value: split.labor, pct: pctOf(split.labor), g1: '#6F9576', g2: '#3E6647', dot: C_LABOR },
    { key: 'overhead', label: 'Indiretos', icon: 'dots' as const, value: split.overhead, pct: pctOf(split.overhead), g1: '#A79279', g2: '#75634E', dot: C_OVERHEAD },
  ];

  // A fatia maior fica sempre ao centro (0°), a mais pequena à esquerda (-50°) e
  // a intermédia à direita (50°) — mesma convenção do gráfico original.
  const ANGLE_BY_RANK = [-50, 50, 0];
  const petals = [...legend].sort((a, b) => a.value - b.value).map((l, i) => ({ ...l, angle: ANGLE_BY_RANK[i] }));

  return (
    <div className="bw-dist" style={{ background: 'var(--paper, #fff)', border: `1px solid ${LINE}`, borderRadius: PANEL_RADIUS, padding: '22px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, alignSelf: 'start', position: 'sticky', top: 20 }}>
      <div style={{ width: '100%', display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <span style={{ font: `600 15px ${F_DISPLAY}`, letterSpacing: '-0.02em', color: INK }}>Distribuição do previsto</span>
      </div>

      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 9 }}>
        {legend.map(l => (
          <div key={l.key} style={{ display: 'grid', gridTemplateColumns: '11px minmax(0,1fr) auto', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 11, height: 11, borderRadius: 2, background: l.dot }} />
            <span style={{ font: `500 14px ${F_BODY}`, color: INK_SOFT, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.label}</span>
            <span style={{ font: `700 13px ${F_MONO}`, color: INK_SOFT, fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>{eur(l.value)}</span>
          </div>
        ))}
      </div>

      <div style={{ position: 'relative', width: 250, height: 190, marginTop: 4 }}>
        <div style={{ position: 'absolute', left: -8, top: -12, width: 430, height: 430, transform: 'scale(0.617)', transformOrigin: '0 0' }}>
          {petals.map((l, i) => {
            const h = petalHeightPx(l.pct);
            return (
              <div key={l.key} style={{ position: 'absolute', left: '50%', top: '58%', transform: `translate(-50%,-50%) rotate(${l.angle}deg) translateY(-${88 + h * 0.28}px)`, zIndex: 10 + i }}>
                <div style={{ width: 126, height: h, borderRadius: '63px 63px 30px 30px', background: `linear-gradient(155deg, ${l.g1} 0%, ${l.g2} 100%)`, boxShadow: `0 22px 36px -20px ${l.g2}`, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 22, transform: `rotate(${-l.angle}deg)` }}>
                  <div style={{ width: 42, height: 42, borderRadius: '50%', background: 'rgba(255,255,255,0.16)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <PetalIcon icon={l.icon} size={23} />
                  </div>
                  <div style={{ marginTop: 8, font: `700 20px ${F_DISPLAY}`, letterSpacing: '-0.01em', color: '#fff', textShadow: '0 1px 2px rgba(0,0,0,0.15)' }}>{Math.round(l.pct)}%</div>
                </div>
              </div>
            );
          })}
          <div style={{ position: 'absolute', left: '50%', top: '58%', transform: 'translate(-50%,-50%)', width: 156, height: 156, borderRadius: '50%', background: '#fff', boxShadow: '0 18px 40px -18px rgba(60,40,10,0.28), inset 0 0 0 7px #faf7f2', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', zIndex: 30 }}>
            <div style={{ font: `600 10px ${F_MONO}`, letterSpacing: '0.1em', textTransform: 'uppercase', color: STONE_SOFT }}>previsto</div>
            <div style={{ marginTop: 3, font: `700 ${grandTotal >= 999_999.5 ? 23 : 30}px ${F_DISPLAY}`, letterSpacing: '-0.035em', lineHeight: 1, color: CLAY_DEEP, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{eur(grandTotal)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Peças pequenas ──────────────────────────────────────────────────────────

const labelStyle: React.CSSProperties = {
  font: `400 10px ${F_MONO}`,
  letterSpacing: '0.12em',
  textTransform: 'uppercase',
  color: STONE_SOFT,
};

const bandHead: React.CSSProperties = {
  alignSelf: 'stretch',
  background: BAND_HEAD,
  padding: '7px 6px',
  margin: '-8px 0',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: 5,
};

const bandFill: React.CSSProperties = {
  alignSelf: 'stretch',
  background: BAND_BODY,
  margin: '-15px 0 -7px',
};

const bandCell: React.CSSProperties = {
  alignSelf: 'stretch',
  background: BAND_BODY,
  padding: '3px 6px',
  display: 'flex',
  alignItems: 'center',
};

const cmpCell: React.CSSProperties = {
  alignSelf: 'stretch',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  padding: '6px 8px',
  margin: '-6px 0',
  font: `700 13px ${F_MONO}`,
  fontVariantNumeric: 'tabular-nums',
};

function initials(name: string) {
  return name.split(/[\s&]+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase() ?? '').join('') || '—';
}

const TITLE_FONT: React.CSSProperties = { font: `600 25px ${F_DISPLAY}`, letterSpacing: '-0.035em', lineHeight: 1.05, color: INK };

function ProjectTitle({ title, onChange }: { title: string; onChange: (title: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);

  if (draft === null) {
    return (
      <h1 style={{ ...TITLE_FONT, margin: '6px 0 0', overflowWrap: 'anywhere' }}>
        {title}
        <button type="button" className="bw-title__edit" onClick={() => setDraft(title)} aria-label="Mudar o nome da obra" title="Mudar o nome da obra">
          <Icon.Rename />
        </button>
      </h1>
    );
  }

  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 4 }}>
      <div className="bw-title__field">
        <span aria-hidden style={{ ...TITLE_FONT, whiteSpace: 'pre' }}>{draft}</span>
        <input
          aria-label="Nome da obra"
          autoFocus
          maxLength={MAX_PROJECT_NAME}
          value={draft}
          onFocus={e => e.target.select()}
          onChange={e => setDraft(e.target.value)}
          onBlur={() => { onChange(draft); setDraft(null); }}
          onKeyDown={e => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') setDraft(null);
          }}
          style={{ ...TITLE_FONT, lineHeight: 1.25 }}
        />
      </div>
      <span style={{ font: `400 11px ${F_MONO}`, color: STONE_SOFT }}>{draft.length}/{MAX_PROJECT_NAME}</span>
    </div>
  );
}

function TabButton({ active, onClick, label, badge, style }: { active: boolean; onClick: () => void; label: string; badge?: number; style?: React.CSSProperties }) {
  return (
    <button
      onClick={onClick}
      style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: '0 4px 12px', display: 'flex', alignItems: 'baseline', gap: 9, borderBottom: `2px solid ${active ? CLAY : 'transparent'}`, ...style }}
    >
      <span style={{ font: `600 15px ${F_DISPLAY}`, letterSpacing: '-0.01em', color: active ? CLAY_DEEP : STONE }}>{label}</span>
      {badge != null && badge > 0 && (
        <span style={{ font: `400 11px ${F_MONO}`, color: '#fff', background: STONE, borderRadius: 999, padding: '2px 7px' }}>{badge}</span>
      )}
    </button>
  );
}

function Swatch({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
      <span style={{ width: 9, height: 9, borderRadius: 2, background: color }} />
      <span style={{ font: `400 13px ${F_BODY}`, color: 'var(--fg-soft, #6f6a61)' }}>{label}</span>
      <span style={{ font: `700 13px ${F_MONO}`, color: INK_SOFT, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
    </div>
  );
}

/** input de célula: sublinhado que acende no foco, laranja quando editado */
function CellInput({ value, edited, onCommit }: { value: string; edited: boolean; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  return (
    <input
      className="bw-input"
      type="text"
      inputMode="decimal"
      value={draft ?? value}
      onChange={e => setDraft(e.target.value)}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        if (draft != null && draft !== value) onCommit(draft);
        setDraft(null);
      }}
      style={{
        width: '100%', background: focused ? 'rgba(255,255,255,0.9)' : 'transparent', border: 'none',
        borderBottom: `1px solid ${focused ? CLAY : edited ? CLAY : LINE}`,
        font: `700 13px ${F_MONO}`, color: INK, textAlign: 'right', padding: '5px 3px',
        outline: 'none', fontVariantNumeric: 'tabular-nums',
      }}
    />
  );
}

// ─── Ícones (stroke currentColor, 24×24) ─────────────────────────────────────

const svg = (d: React.ReactNode, size = 13, stroke = 2.2, color?: string) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color ?? 'currentColor'} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);

const Icon = {
  ChevronLeft: () => svg(<path d="M15 18l-6-6 6-6" />, 12, 2.2, STONE),
  ChevronDown: () => svg(<path d="M19 9l-7 7-7-7" />, 15, 2, STONE_SOFT),
  Plus: ({ color }: { color?: string } = {}) => svg(<path d="M12 4v16m8-8H4" />, 14, 2.2, color),
  PlusSmall: () => (
    <svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round">
      <path d="M6 2.5v7" /><path d="M2.5 6h7" />
    </svg>
  ),
  Minus: () => (
    <svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round">
      <path d="M2.5 6h7" />
    </svg>
  ),
  Check: () => svg(<path d="M20 6L9 17l-5-5" />, 13, 2.4, GREEN),
  Eye: () => svg(<><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></>, 13, 2),
  Rename: () => svg(<><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>, 15, 2),
  Pencil: () => svg(<><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></>, 9, 2.4),
  Revert: () => svg(<><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /></>, 13, 2),
  Edit: () => svg(<><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></>, 13, 2),
  Trash: () => svg(<><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></>, 13, 2),
  More: () => (
    <svg width="16" height="16" viewBox="0 0 24 24">
      <circle cx="12" cy="5" r="1.9" fill="currentColor" />
      <circle cx="12" cy="12" r="1.9" fill="currentColor" />
      <circle cx="12" cy="19" r="1.9" fill="currentColor" />
    </svg>
  ),
  ArrowRight: () => svg(<><path d="M5 12h14" /><path d="M13 6l6 6-6 6" /></>, 12, 2.2),
  Close: () => svg(<path d="M18 6L6 18M6 6l12 12" />, 16, 2.2),
  Alert: () => svg(<><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16.5v.01" /></>, 14, 2.2, CLAY),
};
