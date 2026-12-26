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
 *     onDownloadPdf={downloadPdf}
 *     onBack={onBack}
 *     onAddProposal={openContractorForm}
 *   />
 *
 * Depende de: src/styles/tokens.css (vars) e src/styles/components.css (.btn).
 * Fora isso, só React.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MAX_PROJECT_NAME } from '../../utils/projectName';
import type { BudgetItem, BudgetSection, ProjectDivision } from '../../types';
import { UNIT_LABEL } from '../../utils/units';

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
  /** total na última versão gravada */
  savedTotal: number;
  isSaving?: boolean;
  onQuantityChange: (workType: string, itemId: string, quantity: number) => void;
  onMaterialChange: (workType: string, itemId: string, materialCost: number) => void;
  onRevertItem: (workType: string, itemId: string) => void;
  onTargetBudgetChange: (value: number) => void;
  onSave: () => void;
  onDiscard: () => void;
  onAddDivision: () => void;
  onDownloadPdf: () => void;
  onBack: () => void;
  /** sem divisão, é o formulário que pergunta para qual é */
  onAddProposal: (workType?: string) => void;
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
const HAIRLINE = 'rgba(26,26,24,0.05)';
const PAPER_WARM = 'var(--paper-warm, #faf7f2)';
const F_DISPLAY = "var(--font-display, 'Space Grotesk', sans-serif)";
const F_BODY = "var(--font-body, 'Hanken Grotesk', sans-serif)";
const F_MONO = "var(--font-mono, 'Space Mono', monospace)";

/** cores da composição — as mesmas do gráfico de pétalas */
const C_MATERIAL = '#4f6d8c';
const C_LABOR = '#4c7a55';
const C_OVERHEAD = '#8c7a63';
const GREEN = '#2f6b45';
const RED = '#b23b32';

/** faixa da tabela quando o preço /un está expandido */
const BAND_HEAD = 'rgba(217,119,66,0.09)';
const BAND_BODY = 'rgba(217,119,66,0.055)';

const CARD_RADIUS = 'var(--radius)';

// ─── Formatação ──────────────────────────────────────────────────────────────

const grouper = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 0 });
const eur = (n: number) => `${grouper.format(Math.round(n)).replace(/ | /g, ' ')} €`;
const qtyFmt = (n: number) => n.toLocaleString('pt-PT', { maximumFractionDigits: 2 });
const dec2 = (n: number) => n.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const parseNum = (s: string) => {
  const p = parseFloat(String(s).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(p) ? p : 0;
};

/** Em euros, "30.000" são trinta mil. */
const parseMoney = (s: string) => parseNum(s.replace(/\.(?=\d{3}(\D|$))/g, ''));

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
    pendingCount = 0, isSaved, savedTotal, isSaving = false, onTargetBudgetChange, onSave, onDiscard, onAddDivision,
    onDownloadPdf, onBack, onAddProposal, onEditProposal, onDeleteProposal,
  } = props;

  const [tab, setTab] = useState<'simulacoes' | 'orcamentos'>('simulacoes');
  const [openDivision, setOpenDivision] = useState<string | null>(divisions[0]?.workType ?? null);
  const [showComposition, setShowComposition] = useState(false);

  const grandTotal = useMemo(() => divisions.reduce((t, d) => t + divisionTotal(d), 0), [divisions]);
  const target = targetBudget ?? 0;
  const needsSave = !isSaved || pendingCount > 0;
  const unsavedDiff = pendingCount > 0 ? Math.round(grandTotal) - Math.round(savedTotal) : 0;

  const startProposal = () => {
    setTab('orcamentos');
    onAddProposal();
  };

  return (
    <div className="bw">

      {/* ── Cabeçalho: obra + estado da gravação (visível nos dois separadores) ── */}
      <div className="bw-head">
        <div className="bw-head__row">
          <button className="bw-head__back" onClick={onBack} aria-label="Voltar">
            <Icon.ChevronLeft />
          </button>
          <ProjectTitle title={projectTitle} onChange={onProjectTitleChange} />
          <span className="bw-head__status" style={{ color: needsSave ? CLAY_DEEP : STONE }}>
            {!isSaved
              ? 'Ainda não guardado'
              : pendingCount > 0
                ? `${pendingCount} ${pendingCount === 1 ? 'alteração por guardar' : 'alterações por guardar'}`
                : <><Icon.Check /> Tudo guardado</>}
          </span>
        </div>

        {/* separadores — debaixo do contexto partilhado */}
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4 }}>
          <TabButton active={tab === 'simulacoes'} onClick={() => setTab('simulacoes')} label="A sua estimativa" />
          <TabButton
            active={tab === 'orcamentos'}
            onClick={() => setTab('orcamentos')}
            label="Propostas de empreiteiros"
            badge={proposals.length}
            style={{ marginLeft: 12 }}
          />
        </div>
      </div>

      {/* ── Corpo ── */}
      <div className="bw-body">
        <div className="bw-main">
          {tab === 'simulacoes' ? (
            <SimulationTab
              divisions={divisions}
              openDivision={openDivision}
              onToggleDivision={k => setOpenDivision(prev => (prev === k ? null : k))}
              showComposition={showComposition}
              onShowComposition={setShowComposition}
              editedItemIds={editedItemIds}
              onQuantityChange={props.onQuantityChange}
              onMaterialChange={props.onMaterialChange}
              onRevertItem={props.onRevertItem}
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

        <aside className="bw-side">
          <div className="bw-side__total">
            <div>
              <span>Total estimado</span>
              {unsavedDiff !== 0 && <span>{unsavedDiff > 0 ? '+' : '−'}{eur(Math.abs(unsavedDiff))} por guardar</span>}
            </div>
            <strong style={{ fontSize: grandTotal >= 999_999.5 ? 42 : undefined }}>{eur(grandTotal)}</strong>
          </div>
          <TargetBudget target={target} total={grandTotal} onChange={onTargetBudgetChange} />
          <CostSplit divisions={divisions} />
          <div className="bw-side__block bw-actions">
            <button aria-label="Adicionar divisão" onClick={onAddDivision}><span><Icon.StepPlus /></span>Divisão</button>
            <button aria-label="Adicionar proposta de empreiteiro" onClick={startProposal}><span><Icon.StepPlus /></span>Proposta de empreiteiro</button>
            <button onClick={onDownloadPdf}><span><Icon.Download /></span>Descarregar PDF</button>
          </div>
          <div className={`bw-save${needsSave ? '' : ' bw-save--idle'}`}>
            <strong className="bw-side__mini"><span>Total estimado</span>{eur(grandTotal)}</strong>
            {needsSave && (
              <>
                <button className="btn btn-primary" onClick={onSave} disabled={isSaving}>
                  {isSaving ? 'A guardar…' : isSaved ? 'Guardar alterações' : 'Guardar orçamento'}
                </button>
                {pendingCount > 0 && <button className="bw-save__discard" onClick={onDiscard} disabled={isSaving}>Descartar</button>}
              </>
            )}
          </div>
        </aside>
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
  onShowComposition: (show: boolean) => void;
  editedItemIds: string[];
  onQuantityChange: BudgetWorkspaceProps['onQuantityChange'];
  onMaterialChange: BudgetWorkspaceProps['onMaterialChange'];
  onRevertItem: BudgetWorkspaceProps['onRevertItem'];
  onGoToProposals: () => void;
  proposals: ContractorProposal[];
}

function SimulationTab(p: SimulationTabProps) {
  const [materialFocus, setMaterialFocus] = useState<string | null>(null);
  /**
   * 8 colunas fixas; as 3 do meio só existem com o preço /un expandido e
   * formam uma faixa laranja contínua (cabeçalho mais saturado, corpo ténue).
   */
  const gridCols = p.showComposition
    ? 'minmax(0,1fr) 112px 40px 100px 88px 82px 108px 92px 28px'
    : 'minmax(0,1fr) 124px 52px 140px 120px 30px';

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
              <div style={{ width: 30, height: 30, borderRadius: 'var(--radius-sm)', background: CLAY, display: 'flex', alignItems: 'center', justifyContent: 'center', font: `700 12px ${F_MONO}`, color: '#fff' }}>{di + 1}</div>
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
                  <div style={{ textAlign: 'center' }}>Quant.</div>
                  <div style={{ textAlign: 'center' }}>Un.</div>
                  {p.showComposition && (
                    <>
                      <div style={{ ...bandHead, paddingLeft: 8, color: C_MATERIAL }}>Material /un</div>
                      <div style={{ ...bandHead, color: '#3e6647' }}>Mão de obra /un</div>
                      <div style={{ ...bandHead, paddingRight: 8, color: '#75634e' }}>Indiretos /un</div>
                    </>
                  )}
                  <button
                    onClick={() => { setMaterialFocus(null); p.onShowComposition(!p.showComposition); }}
                    title={p.showComposition ? 'Fechar a decomposição do preço' : 'Ver como o preço /un é composto'}
                    style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 7, font: `400 10px ${F_MONO}`, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'inherit' }}
                  >
                    <span className="bw-wide">Preço /un</span>
                    <span className="bw-narrow">{p.showComposition ? 'Esconder composição do preço' : 'Ver composição do preço'}</span>
                    <span className={p.showComposition ? undefined : 'bw-narrow'} style={{ width: 17, height: 17, borderRadius: 5, flexShrink: 0, background: CLAY, padding: 4 }}>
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
                          style={{ display: 'grid', gridTemplateColumns: gridCols, alignItems: 'center', minHeight: 52, padding: '0 24px', borderBottom: `1px solid ${HAIRLINE}`, background: edited ? 'rgba(217,119,66,0.04)' : 'transparent' }}
                        >
                          <div className="bw-item__name" style={{ font: `400 14px/1.35 ${F_BODY}`, color: INK_SOFT, padding: '9px 14px 9px 0', textWrap: 'pretty' as never }}>{item.name}</div>

                          <div className="bw-item__qty" style={{ padding: '3px 0' }}>
                            <QuantityStepper
                              label={item.name}
                              value={item.quantity}
                              onChange={v => p.onQuantityChange(d.workType, item.id, v)}
                            />
                          </div>

                          <div className="bw-item__un" style={{ textAlign: 'center', font: `400 13px ${F_BODY}`, color: STONE }}>{UNIT_LABEL[item.unit] ?? item.unit}</div>

                          {p.showComposition && (
                            <>
                              <div className="bw-item__part" data-label="Material /un" style={{ ...bandCell, paddingLeft: 8 }}>
                                <NumberInput
                                  key={materialFocus === item.id ? 'focus' : 'idle'}
                                  className="bw-pill bw-pill--input"
                                  label={`Preço do material por unidade: ${item.name}`}
                                  autoFocus={materialFocus === item.id}
                                  value={dec2(sp.material)}
                                  parse={parseMoney}
                                  onCommit={v => p.onMaterialChange(d.workType, item.id, v)}
                                />
                              </div>
                              <div className="bw-item__part" data-label="M. de obra /un" style={{ ...bandCell, justifyContent: 'flex-end', font: `400 13px ${F_DISPLAY}`, color: STONE, fontVariantNumeric: 'tabular-nums' }}>{dec2(sp.labor)}</div>
                              <div className="bw-item__part" data-label="Indiretos /un" style={{ ...bandCell, paddingRight: 8, justifyContent: 'flex-end', font: `400 13px ${F_DISPLAY}`, color: STONE, fontVariantNumeric: 'tabular-nums' }}>{dec2(sp.overhead)}</div>
                            </>
                          )}

                          <div className="bw-item__unit" style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className={`bw-pill${p.showComposition ? ' bw-pill--sm' : ''}`}
                              aria-label={`Mudar o preço de ${item.name}: ${dec2(item.unitPrice)} € por unidade`}
                              onClick={() => { setMaterialFocus(item.id); p.onShowComposition(true); }}
                            >
                              {dec2(item.unitPrice)} €
                            </button>
                          </div>
                          <div className="bw-item__total" style={{ textAlign: 'right', font: `600 15px ${F_DISPLAY}`, letterSpacing: '-0.01em', color: INK, fontVariantNumeric: 'tabular-nums' }}>{eur(item.unitPrice * item.quantity)}</div>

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
      <div className="bw-stack bw-best">
        <div>
          <div style={labelStyle}>Melhor combinação de propostas</div>
          <div className="bw-best__line">
            <strong>{eur(best)}</strong>
            <span style={{ fontWeight: 600, color: vsSim.color }}>{vsSim.label} vs. simulação</span>
            <span>· {vsBudget}</span>
          </div>
        </div>
        <p>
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
              <div style={{ width: 30, height: 30, borderRadius: 'var(--radius-sm)', background: CLAY, display: 'flex', alignItems: 'center', justifyContent: 'center', font: `700 12px ${F_MONO}`, color: '#fff' }}>{di + 1}</div>
              <div>
                <div style={{ font: `600 18px/1.1 ${F_DISPLAY}`, letterSpacing: '-0.025em', color: INK }}>{d.label}</div>
                <div style={{ marginTop: 4, font: `400 11px ${F_MONO}`, color: STONE_SOFT }}>
                  {offers.length === 0 ? 'sem propostas' : `${offers.length} ${offers.length === 1 ? 'proposta' : 'propostas'}`}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ ...labelStyle, color: STONE_SOFT }}>Simulação Pato + Bravo</div>
                <div style={{ marginTop: 3, font: `700 20px ${F_DISPLAY}`, letterSpacing: '-0.03em', color: STONE, fontVariantNumeric: 'tabular-nums' }}>{eur(simTotal)}</div>
              </div>
            </div>

            {offers.map(o => {
              const dv = deviation(simTotal, o.total);
              const nItems = countItems(d);
              const nPriced = countPriced(d, o);
              const isBest = cheapest != null && nPriced === nItems && o.total === cheapest && o.total < simTotal;
              return (
                <div key={o.id} className="bw-offer">
                  <div className="bw-offer__who">
                    <span className="bw-offer__mark" aria-hidden="true">{initials(o.contractorName)}</span>
                    <div style={{ minWidth: 0 }}>
                      <div className="bw-offer__name">{o.contractorName}</div>
                      {o.meta && <div style={{ marginTop: 2, font: `400 11px ${F_MONO}`, color: STONE_SOFT }}>{o.meta}</div>}
                      {nPriced < nItems && (
                        <div style={{ marginTop: 2, font: `500 12px ${F_BODY}`, color: CLAY_DEEP }}>Só tem preço em {nPriced} de {nItems} alíneas</div>
                      )}
                    </div>
                    {isBest && <span className="bw-tag">mais baixa</span>}
                  </div>
                  <div className="bw-offer__total">{eur(o.total)}</div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ font: `600 14px ${F_BODY}`, color: dv.color, fontVariantNumeric: 'tabular-nums' }}>{dv.label}</div>
                    <div style={{ marginTop: 2, font: `400 11px ${F_MONO}`, color: STONE_SOFT }}>{dv.pctLabel} vs. simulação</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <button
                      className="bw-pill bw-pill--action"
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
              <div className="bw-stack bw-none">
                <p>
                  Ainda sem propostas. Adicione a proposta de um empreiteiro para a comparar, alínea a alínea, com os <strong style={{ fontWeight: 600, color: INK_SOFT }}>{eur(simTotal)}</strong> da simulação.
                </p>
                <button className="btn btn-primary btn--sm" onClick={() => p.onAddProposal(d.workType)}>Adicionar proposta</button>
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
              <button className="bw-more" onClick={() => p.onAddProposal(d.workType)}>
                <span><Icon.StepPlus /></span>
                Adicionar outra proposta
              </button>
            )}
          </div>
        );
      })}

      {menuAnchor && createPortal(
        <>
          <div onClick={() => setMenuAnchor(null)} style={{ position: 'fixed', inset: 0, zIndex: 200 }} />
          <div style={{ position: 'fixed', top: menuAnchor.top, right: menuAnchor.right, background: 'var(--paper, #fff)', border: `1px solid ${LINE}`, borderRadius: 'var(--radius)', boxShadow: '0 14px 32px -10px rgba(26,26,24,0.25)', overflow: 'hidden', minWidth: 172, zIndex: 201 }}>
            <button
              onClick={() => { const id = menuAnchor.id; setMenuAnchor(null); p.onEditProposal(id); }}
              style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 9, padding: '10px 14px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left', font: `500 13px ${F_BODY}`, color: INK_SOFT }}
            >
              <Icon.Edit /> Editar proposta
            </button>
            <button
              onClick={() => { const id = menuAnchor.id; setMenuAnchor(null); p.onDeleteProposal(id); }}
              style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 9, padding: '10px 14px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left', font: `500 13px ${F_BODY}`, color: RED, borderTop: `1px solid ${HAIRLINE}` }}
            >
              <Icon.Trash /> Eliminar proposta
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

interface PickerProps {
  label: string;
  value: string;
  options: { key: string; label: string; total: number }[];
  onChange: (key: string) => void;
}

function ProposalPicker({ label, value, options, onChange }: PickerProps) {
  const [menu, setMenu] = useState<{ left: number; top: number; maxHeight: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const isOpen = menu !== null;

  useEffect(() => {
    if (!isOpen) return;
    listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
    // Só fecha se o botão sair do sítio: ao tocar, a página pode ainda estar a acabar de deslizar.
    const openedAt = buttonRef.current!.getBoundingClientRect();
    const closeIfMoved = () => {
      const now = buttonRef.current?.getBoundingClientRect();
      if (!now || Math.abs(now.top - openedAt.top) > 4 || Math.abs(now.left - openedAt.left) > 4) setMenu(null);
    };
    window.addEventListener('scroll', closeIfMoved, true);
    window.addEventListener('resize', closeIfMoved);
    return () => {
      window.removeEventListener('scroll', closeIfMoved, true);
      window.removeEventListener('resize', closeIfMoved);
    };
  }, [isOpen]);

  const open = () => {
    const rect = buttonRef.current!.getBoundingClientRect();
    const width = Math.min(300, window.innerWidth - 24);
    const height = options.length * 44 + 14;
    const below = window.innerHeight - rect.bottom - 20;
    const above = rect.top - 20;
    const goesUp = height > below && above > below;
    const maxHeight = Math.min(height, goesUp ? above : below);
    setMenu({
      left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
      top: goesUp ? rect.top - 8 - maxHeight : rect.bottom + 8,
      maxHeight,
    });
  };

  const close = () => {
    setMenu(null);
    buttonRef.current?.focus({ preventScroll: true });
  };

  const handleKeys = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); close(); return; }
    const items = [...listRef.current!.querySelectorAll<HTMLElement>('[role="option"]')];
    const current = items.indexOf(document.activeElement as HTMLElement);
    const next = { ArrowDown: current + 1, ArrowUp: current - 1, Home: 0, End: items.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    items[(next + items.length) % items.length].focus();
  };

  const selected = options.find(o => o.key === value);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="bw-pill bw-picker"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`${label}: ${selected?.label}`}
        onClick={open}
      >
        <span>{selected?.label}</span>
        <Icon.PickerDown />
      </button>
      {menu && createPortal(
        <>
          <div onClick={close} style={{ position: 'fixed', inset: 0, zIndex: 200 }} />
          <div ref={listRef} role="listbox" aria-label={label} className="bw-picker__list" style={menu} onKeyDown={handleKeys}>
            {options.map(o => (
              <button key={o.key} type="button" role="option" aria-selected={o.key === value} tabIndex={-1} onClick={() => { onChange(o.key); close(); }}>
                <span>{o.key === value && <Icon.PickerCheck />}</span>
                <span>{o.label}</span>
                <span>{eur(o.total)}</span>
              </button>
            ))}
          </div>
        </>,
        document.body,
      )}
    </>
  );
}

export function LineItemComparison({ division, offers, selection, onSelect, onClose }: ComparisonProps) {
  const options = [
    ...offers.map(o => ({ key: o.id, label: o.contractorName, initials: initials(o.contractorName), total: o.total })),
    { key: SIM_KEY, label: 'Simulação Pato + Bravo', initials: 'PB', total: divisionTotal(division) },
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

  const totalDiff = Math.abs(totalA - totalB) < 0.5
    ? 'totais iguais'
    : `${eur(Math.abs(totalA - totalB))} de diferença`;

  return (
    <div className="bw-cmp" role="region" aria-label="Comparação alínea a alínea">
      <div className="bw-cmp__bar">
        <div className="bw-cmp__pick">
          <ProposalPicker label="Primeira proposta a comparar" value={A.key} options={options} onChange={k => onSelect('a', k)} />
          <span>vs.</span>
          <ProposalPicker label="Segunda proposta a comparar" value={B.key} options={options} onChange={k => onSelect('b', k)} />
        </div>
        <p>{A.initials} mais baixa em {winsA} {winsA === 1 ? 'alínea' : 'alíneas'} · {B.initials} em {winsB}</p>
        <button className="bw-cmp__close" onClick={onClose} title="Fechar comparação" aria-label="Fechar comparação"><Icon.Close /></button>
      </div>

      <div className="bw-cmp__row bw-cmp__row--head">
        <div>Alínea</div>
        <div>Quant</div>
        <div>{A.initials}</div>
        <div>{B.initials}</div>
        <div>Diferença</div>
      </div>

      {rows.map(section => (
        <div key={section.title}>
          <div className="bw-cmp__sec"><span>{section.title}</span></div>
          {section.items.map(r => (
            <div key={r.item.id} className="bw-cmp__row">
              <div>{r.item.name}</div>
              <div>{qtyFmt(r.item.quantity)} {UNIT_LABEL[r.item.unit] ?? r.item.unit}</div>
              <CompareValue value={r.va} isLower={r.both && (r.va as number) < (r.vb as number)} />
              <CompareValue value={r.vb} isLower={r.both && (r.vb as number) < (r.va as number)} />
              <div style={{ color: r.diffColor }}>
                {r.diffLabel}
                {r.tag && <span className="bw-tag bw-tag--sm">{r.tag}</span>}
              </div>
            </div>
          ))}
        </div>
      ))}

      <div className="bw-cmp__row bw-cmp__row--total">
        <div>Total da divisão</div>
        <div />
        <div>{eur(totalA)}</div>
        <div>{eur(totalB)}</div>
        <div>{totalDiff}</div>
      </div>

      {gaps > 0 && (
        <div className="bw-cmp__note">
          <Icon.Alert />
          {gaps} {gaps === 1 ? 'alínea não está' : 'alíneas não estão'} nos dois lados — confirme o âmbito antes de decidir.
        </div>
      )}
    </div>
  );
}

function CompareValue({ value, isLower }: { value: number | null; isLower: boolean }) {
  if (value == null) return <div className="bw-cmp__none">não inclui</div>;
  return <div><span className={isLower ? 'bw-cmp__low' : undefined}>{eur(value)}</span></div>;
}

// ─── Barra lateral ───────────────────────────────────────────────────────────

function TargetBudget({ target, total, onChange }: { target: number; total: number; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const isEditing = draft !== null || target <= 0;
  const diff = Math.round(target) - Math.round(total);

  const commit = () => {
    if (draft === null) return;
    if (!draft.trim()) onChange(0);
    else if (/\d/.test(draft)) onChange(parseMoney(draft));
    setDraft(null);
  };

  const share = diff < 0 ? (target / total) * 100 : (total / target) * 100;

  return (
    <div className="bw-side__block bw-target">
      {isEditing ? (
        <form onSubmit={e => { e.preventDefault(); commit(); }}>
          <label className="bw-side__heading" htmlFor="bw-target">Quanto quer gastar?</label>
          <div className="bw-target__row">
            <div className="bw-target__field">
              <input
                id="bw-target"
                type="text"
                inputMode="decimal"
                autoFocus={target > 0}
                placeholder="Ex.: 30 000"
                value={draft ?? ''}
                onFocus={e => e.target.select()}
                onChange={e => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={e => { if (e.key === 'Escape') setDraft(null); }}
              />
              <span>€</span>
            </div>
            <button type="submit" className="bw-pill">Definir</button>
          </div>
        </form>
      ) : (
        <div className={diff < 0 ? 'bw-target--over' : diff > 0 ? 'bw-target--under' : undefined}>
          <div className="bw-target__bar">
            <div style={{ width: `${share}%` }} />
            {diff !== 0 && <div />}
          </div>
          <div className="bw-target__set">
            <strong>{diff === 0 ? 'Mesmo no limite' : diff > 0 ? `Sobram ${eur(diff)}` : `${eur(-diff)} acima`}</strong>
            <div>
              <span>Budget</span>
              <button className="bw-pill" aria-label={`Alterar o budget: ${eur(target)}`} onClick={() => setDraft(grouper.format(target))}>
                {eur(target)}<Icon.Rename />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CostSplit({ divisions }: { divisions: ProjectDivision[] }) {
  const split = allSplit(divisions);
  const sum = split.material + split.labor + split.overhead;
  const rows = [
    { label: 'Materiais', value: split.material, tint: '#d5dce3' },
    { label: 'Mão de obra', value: split.labor, tint: '#d4dfd6' },
    { label: 'Indiretos', value: split.overhead, tint: '#e3dfda' },
  ];

  return (
    <div className="bw-side__block bw-side__split">
      <div className="bw-side__heading">Como se divide o custo</div>
      {rows.map(r => {
        const share = sum > 0 ? (r.value / sum) * 100 : 0;
        return (
          <div key={r.label} className="bw-split__row">
            <div style={{ width: `${share}%`, background: r.tint }} />
            <span>{r.label}</span>
            <small>{Math.round(share)}%</small>
            <strong>{eur(r.value)}</strong>
          </div>
        );
      })}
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

function initials(name: string) {
  return name.split(/[\s&]+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase() ?? '').join('') || '—';
}

const TITLE_FONT: React.CSSProperties = { font: `600 25px ${F_DISPLAY}`, letterSpacing: '-0.035em', lineHeight: 1.05, color: INK };

function ProjectTitle({ title, onChange }: { title: string; onChange: (title: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);

  if (draft === null) {
    return (
      <h1 className="bw-title" style={TITLE_FONT}>
        {title}
        <button type="button" className="bw-title__edit" onClick={() => setDraft(title)} aria-label="Mudar o nome da obra" title="Mudar o nome da obra">
          <Icon.Rename />
        </button>
      </h1>
    );
  }

  return (
    <div className="bw-title" style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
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
      className="bw-tab"
      onClick={onClick}
      style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: '0 4px 12px', display: 'flex', alignItems: 'baseline', borderBottom: `2px solid ${active ? CLAY : 'transparent'}`, ...style }}
    >
      <span style={{ fontFamily: F_DISPLAY, fontWeight: 600, letterSpacing: '-0.01em', whiteSpace: 'nowrap', color: active ? CLAY_DEEP : STONE }}>{label}</span>
      {badge != null && badge > 0 && (
        <span style={{ font: `400 11px ${F_MONO}`, color: '#fff', background: STONE, borderRadius: 'var(--radius-sm)', margin: '-4px 0', padding: '2px 7px' }}>{badge}</span>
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

interface NumberInputProps {
  label: string;
  value: string;
  className: string;
  autoFocus?: boolean;
  parse: (text: string) => number;
  onCommit: (value: number) => void;
}

/** Só grava ao sair do campo ou com Enter; texto sem números repõe o valor. */
function NumberInput({ label, value, className, autoFocus, parse, onCommit }: NumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      className={className}
      type="text"
      inputMode="decimal"
      aria-label={label}
      autoFocus={autoFocus}
      value={draft ?? value}
      onFocus={e => e.target.select()}
      onChange={e => setDraft(e.target.value)}
      onBlur={() => {
        if (draft != null && draft !== value && /\d/.test(draft)) onCommit(Math.max(0, parse(draft)));
        setDraft(null);
      }}
      onKeyDown={e => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') setDraft(null);
      }}
    />
  );
}

function QuantityStepper({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const step = (by: number) => onChange(Math.max(0, Math.round((value + by) * 100) / 100));
  return (
    <div className="bw-step">
      <button type="button" aria-label={`Diminuir a quantidade de ${label}`} disabled={value <= 0} onClick={() => step(-1)}><Icon.StepMinus /></button>
      <NumberInput className={`bw-step__value${qtyFmt(value).length > 4 ? ' bw-step__value--long' : ''}`} label={`Quantidade de ${label}`} value={qtyFmt(value)} parse={parseNum} onCommit={onChange} />
      <button type="button" aria-label={`Aumentar a quantidade de ${label}`} onClick={() => step(1)}><Icon.StepPlus /></button>
    </div>
  );
}

// ─── Ícones (stroke currentColor, 24×24) ─────────────────────────────────────

const svg = (d: React.ReactNode, size = 13, stroke = 2.2, color?: string) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color ?? 'currentColor'} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);

const Icon = {
  ChevronLeft: () => svg(<path d="M15 18l-6-6 6-6" />, 12, 2.2, STONE),
  ChevronDown: () => svg(<path d="M19 9l-7 7-7-7" />, 15, 2, STONE_SOFT),
  PlusSmall: () => (
    <svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round">
      <path d="M6 2.5v7" /><path d="M2.5 6h7" />
    </svg>
  ),
  PickerDown: () => svg(<path d="M6 9l6 6 6-6" />, 13, 2.4),
  PickerCheck: () => svg(<path d="M20 6L9 17l-5-5" />, 14, 2.4),
  StepMinus: () => svg(<path d="M5 12h14" />, 13, 2.4),
  StepPlus: () => svg(<path d="M12 5v14M5 12h14" />, 13, 2.4),
  Minus: () => (
    <svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round">
      <path d="M2.5 6h7" />
    </svg>
  ),
  Check: () => svg(<path d="M20 6L9 17l-5-5" />, 13, 2.4, GREEN),
  Download: () => svg(<path d="M12 4v11M7 11l5 5 5-5M5 20h14" />, 13, 2.4),
  Rename: () => svg(<><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>, 15, 2),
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
