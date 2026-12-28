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
 *     onRequestQuotes={openQuoteRequests}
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
import { itemKey, MAX_DIVISION_NAME } from '../../utils/divisions';
import type { BudgetItem, ProjectDivision } from '../../types';
import { unitLabel } from '../../utils/units';
import QuantityStepper, { NumberInput } from '../QuantityStepper';
import { parseNum, qtyFmt } from '../../utils/numbers';
import { t } from '../../i18n';
import { sectionTotal, sectionsTotal } from '../../utils/budgetTotal';
import { countProposals, type ContractorProposal } from '../../utils/proposals';

// ─── Tipos públicos ──────────────────────────────────────────────────────────

export type BudgetTab = 'simulacoes' | 'orcamentos';

export interface BudgetWorkspaceProps {
  tab: BudgetTab;
  onTabChange: (tab: BudgetTab) => void;
  projectTitle: string;
  onProjectTitleChange: (title: string) => void;
  divisions: ProjectDivision[];
  targetBudget: number | null;
  proposals?: ContractorProposal[];
  /** itemKey das alíneas com edição por gravar — desenha o botão de reverter */
  editedItemIds?: string[];
  /** nº de alterações pendentes face à última versão gravada */
  pendingCount?: number;
  /** false enquanto a obra nunca foi gravada na conta do cliente */
  isSaved: boolean;
  /** total na última versão gravada */
  savedTotal: number;
  isSaving?: boolean;
  onDivisionNameChange: (divisionId: string, name: string) => void;
  onQuantityChange: (divisionId: string, itemId: string, quantity: number) => void;
  onMaterialChange: (divisionId: string, itemId: string, materialCost: number) => void;
  onRevertItem: (divisionId: string, itemId: string) => void;
  onTargetBudgetChange: (value: number) => void;
  onSave: () => void;
  onDiscard: () => void;
  onAddDivision: () => void;
  onDownloadPdf: () => void;
  onRequestQuotes: () => void;
  onBack: () => void;
  /** sem divisão, é o formulário que pergunta para qual é */
  onAddProposal: (divisionId?: string) => void;
  onEditProposal: (id: string) => void;
  onDeleteProposal: (id: string) => void;
  /** Abre uma proposta recebida pelo link ou em PDF */
  onShowProposal: (id: string) => void;
  onDownloadAttachment: (id: string) => void;
}

// ─── Paleta local (o que não existe em tokens.css) ───────────────────────────

const CLAY = 'var(--clay, #d97742)';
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
const RED = 'var(--danger)';

/** faixa da tabela quando o preço /un está expandido */
const BAND_HEAD = 'rgba(217,119,66,0.09)';
const BAND_BODY = 'rgba(217,119,66,0.055)';

const CARD_RADIUS = 'var(--radius)';

// ─── Formatação ──────────────────────────────────────────────────────────────

const grouper = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 0 });
const eur = (n: number) => `${grouper.format(Math.round(n)).replace(/\u00a0|\u202f/g, ' ')} €`;
const dec2 = (n: number) => n.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Em euros, "30.000" são trinta mil. */
const parseMoney = (s: string) => parseNum(s.replace(/\.(?=\d{3}(\D|$))/g, ''));

/**
 * Convenção partilhada com o BudgetComparisonView:
 * diferença positiva = valor ABAIXO da referência (↓, verde);
 * negativa = acima (↑, vermelho); igual = neutro.
 */
function deviation(baseline: number, value: number) {
  const diff = baseline - value;
  if (Math.abs(diff) < 0.005) return { label: t('= igual'), pctLabel: t('igual à simulação'), color: STONE };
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

const divisionTotal = (d: ProjectDivision) => sectionsTotal(d.budget.sections);
const countItems = (d: ProjectDivision) =>
  d.budget.sections.reduce((n, s) => n + s.items.length, 0);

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
    tab, onTabChange: setTab, onDownloadPdf, onRequestQuotes, onBack, onAddProposal, onEditProposal, onDeleteProposal,
  onShowProposal, onDownloadAttachment,
  } = props;

  const [openDivision, setOpenDivision] = useState<number | null>(0);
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
          <button className="bw-head__back" onClick={onBack} aria-label={t('Voltar')}>
            <Icon.ChevronLeft />
          </button>
          <EditableName
            as="h1"
            name={projectTitle}
            font={TITLE_FONT}
            editLabel={t('Mudar o nome da obra')}
            fieldLabel={t('Nome da obra')}
            maxLength={MAX_PROJECT_NAME}
            onChange={onProjectTitleChange}
          />
          <span className="bw-head__status" style={{ color: needsSave ? INK : STONE }}>
            {!isSaved
              ? t('Ainda não guardado')
              : pendingCount > 0
                ? `${pendingCount} ${pendingCount === 1 ? t('alteração por guardar') : t('alterações por guardar')}`
                : <><Icon.Check /> {t('Tudo guardado')}</>}
          </span>
        </div>

        {/* separadores — debaixo do contexto partilhado */}
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4 }}>
          <TabButton active={tab === 'simulacoes'} onClick={() => setTab('simulacoes')} label={t('A sua estimativa')} />
          <TabButton
            active={tab === 'orcamentos'}
            onClick={() => setTab('orcamentos')}
            label={t('Propostas de empreiteiros')}
            badge={countProposals(proposals)}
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
              onDivisionNameChange={props.onDivisionNameChange}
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
              onRequestQuotes={onRequestQuotes}
              onAddProposal={onAddProposal}
              onEditProposal={onEditProposal}
              onDeleteProposal={onDeleteProposal}
              onShowProposal={onShowProposal}
              onDownloadAttachment={onDownloadAttachment}
            />
          )}
        </div>

        <aside className="bw-side">
          <div className="bw-side__total">
            <div>
              <span>{t('Total estimado')}</span>
              {unsavedDiff !== 0 && <span>{unsavedDiff > 0 ? '+' : '−'}{eur(Math.abs(unsavedDiff))} {t('por guardar')}</span>}
            </div>
            <strong style={{ fontSize: grandTotal >= 999_999.5 ? 42 : undefined }}>{eur(grandTotal)}</strong>
          </div>
          <TargetBudget target={target} total={grandTotal} onChange={onTargetBudgetChange} />
          <CostSplit divisions={divisions} />
          <div className="bw-side__block bw-quotes">
            <button className="btn btn-primary btn--full" onClick={onRequestQuotes}>{t('Pedir orçamentos')}</button>
            <p>{t('Envie a lista de trabalhos a empreiteiros, sem os seus preços.')}</p>
          </div>
          <div className="bw-side__block bw-actions">
            <button aria-label={t('Adicionar divisão')} onClick={onAddDivision}><span><Icon.StepPlus /></span>{t('Divisão')}</button>
            <button aria-label={t('Adicionar proposta de empreiteiro')} onClick={startProposal}><span><Icon.StepPlus /></span>{t('Proposta de empreiteiro')}</button>
            <button onClick={onDownloadPdf}><span><Icon.Download /></span>{t('Descarregar PDF')}</button>
          </div>
          <div className={`bw-save${needsSave ? '' : ' bw-save--idle'}`}>
            <strong className="bw-side__mini"><span>{t('Total estimado')}</span>{eur(grandTotal)}</strong>
            {needsSave && (
              <>
                <button className="btn btn-primary" onClick={onSave} disabled={isSaving}>
                  {isSaving ? t('A guardar…') : isSaved ? t('Guardar alterações') : t('Guardar orçamento')}
                </button>
                {pendingCount > 0 && <button className="bw-save__discard" onClick={onDiscard} disabled={isSaving}>{t('Descartar')}</button>}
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
  /** posição da divisão aberta; os ids mudam ao guardar como novo */
  openDivision: number | null;
  onToggleDivision: (index: number) => void;
  onDivisionNameChange: BudgetWorkspaceProps['onDivisionNameChange'];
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
        const isOpen = p.openDivision === di;
        const total = divisionTotal(d);
        const split = divisionSplit(d);
        const nProposals = p.proposals.filter(x => x.divisionId === d.id).length;

        return (
          <div key={d.id} style={{ background: 'var(--paper, #fff)', border: `1px solid ${LINE}`, borderRadius: CARD_RADIUS, overflow: 'hidden' }}>
            <div
              className="bw-div"
              style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'auto minmax(0,1fr) auto auto', alignItems: 'center', gap: 16, padding: '15px 24px' }}
            >
              <div style={{ width: 30, height: 30, borderRadius: 'var(--radius-sm)', background: CLAY, display: 'flex', alignItems: 'center', justifyContent: 'center', font: `700 12px ${F_MONO}`, color: '#fff' }}>{di + 1}</div>
              <div className="bw-div__name" style={{ minWidth: 0 }}>
                <EditableName
                  name={d.label}
                  font={DIVISION_FONT}
                  editLabel={t('Mudar o nome da divisão: {{name}}', { name: d.label })}
                  fieldLabel={t('Nome da divisão')}
                  maxLength={MAX_DIVISION_NAME}
                  onChange={name => p.onDivisionNameChange(d.id, name)}
                >
                  <button type="button" className="bw-div__toggle" aria-expanded={isOpen} onClick={() => p.onToggleDivision(di)}>{d.label}</button>
                </EditableName>
                <div style={{ marginTop: 4, font: `400 11px ${F_MONO}`, color: STONE_SOFT }}>{countItems(d)} {t('alíneas')}</div>
              </div>
              <div className="bw-div__total" style={{ textAlign: 'right' }}>
                <div style={{ ...labelStyle, color: STONE_SOFT }}>{t('Subtotal')}</div>
                <div style={{ marginTop: 3, font: `700 20px ${F_DISPLAY}`, letterSpacing: '-0.03em', color: CLAY, fontVariantNumeric: 'tabular-nums' }}>{eur(total)}</div>
              </div>
              <span style={{ display: 'flex', transform: `rotate(${isOpen ? 180 : 0}deg)`, transition: 'transform 0.18s ease' }}>
                <Icon.ChevronDown />
              </span>
            </div>

            {isOpen && (
              <div style={{ borderTop: `1px solid ${LINE}` }}>
                {/* cabeçalho da tabela */}
                <div className="bw-thead" style={{ display: 'grid', gridTemplateColumns: gridCols, alignItems: 'center', padding: '8px 24px', background: PAPER_WARM, borderBottom: `1px solid rgba(26,26,24,0.08)`, font: `400 10px/1.3 ${F_MONO}`, letterSpacing: '0.1em', textTransform: 'uppercase', color: STONE }}>
                  <div>{t('Descrição')}</div>
                  <div style={{ textAlign: 'center' }}>{t('Quant.')}</div>
                  <div style={{ textAlign: 'center' }}>{t('Un.')}</div>
                  {p.showComposition && (
                    <>
                      <div style={{ ...bandHead, paddingLeft: 8, color: C_MATERIAL }}>{t('Material /un')}</div>
                      <div style={{ ...bandHead, color: '#3e6647' }}>{t('Mão de obra /un')}</div>
                      <div style={{ ...bandHead, paddingRight: 8, color: '#75634e' }}>{t('Indiretos /un')}</div>
                    </>
                  )}
                  <button
                    onClick={() => { setMaterialFocus(null); p.onShowComposition(!p.showComposition); }}
                    title={p.showComposition ? t('Fechar a decomposição do preço') : t('Ver como o preço /un é composto')}
                    style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 7, font: `400 10px ${F_MONO}`, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'inherit' }}
                  >
                    <span className="bw-wide">{t('Preço /un')}</span>
                    <span className="bw-narrow">{p.showComposition ? t('Esconder composição do preço') : t('Ver composição do preço')}</span>
                    <span className={p.showComposition ? undefined : 'bw-narrow'} style={{ width: 17, height: 17, borderRadius: 5, flexShrink: 0, background: CLAY, padding: 4 }}>
                      {p.showComposition ? <Icon.Minus /> : <Icon.PlusSmall />}
                    </span>
                  </button>
                  <div style={{ textAlign: 'right' }}>{t('Preço total')}</div>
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
                      const edited = p.editedItemIds.includes(itemKey(d.id, item.id));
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
                              onChange={v => p.onQuantityChange(d.id, item.id, v)}
                            />
                          </div>

                          <div className="bw-item__un" style={{ textAlign: 'center', font: `400 13px ${F_BODY}`, color: STONE }}>{unitLabel(item.unit)}</div>

                          {p.showComposition && (
                            <>
                              <div className="bw-item__part" data-label={t('Material /un')} style={{ ...bandCell, paddingLeft: 8 }}>
                                <NumberInput
                                  key={materialFocus === itemKey(d.id, item.id) ? 'focus' : 'idle'}
                                  className="bw-pill bw-pill--input"
                                  label={t('Preço do material por unidade: {{name}}', { name: item.name })}
                                  autoFocus={materialFocus === itemKey(d.id, item.id)}
                                  value={dec2(sp.material)}
                                  parse={parseMoney}
                                  onCommit={v => p.onMaterialChange(d.id, item.id, v)}
                                />
                              </div>
                              <div className="bw-item__part" data-label={t('M. de obra /un')} style={{ ...bandCell, justifyContent: 'flex-end', font: `400 13px ${F_DISPLAY}`, color: STONE, fontVariantNumeric: 'tabular-nums' }}>{dec2(sp.labor)}</div>
                              <div className="bw-item__part" data-label={t('Indiretos /un')} style={{ ...bandCell, paddingRight: 8, justifyContent: 'flex-end', font: `400 13px ${F_DISPLAY}`, color: STONE, fontVariantNumeric: 'tabular-nums' }}>{dec2(sp.overhead)}</div>
                            </>
                          )}

                          <div className="bw-item__unit" style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className={`bw-pill${p.showComposition ? ' bw-pill--sm' : ''}`}
                              aria-label={t('Mudar o preço de {{name}}: {{price}} € por unidade', { name: item.name, price: dec2(item.unitPrice) })}
                              onClick={() => { setMaterialFocus(itemKey(d.id, item.id)); p.onShowComposition(true); }}
                            >
                              {dec2(item.unitPrice)} €
                            </button>
                          </div>
                          <div className="bw-item__total" style={{ textAlign: 'right', font: `600 15px ${F_DISPLAY}`, letterSpacing: '-0.01em', color: INK, fontVariantNumeric: 'tabular-nums' }}>{eur(item.unitPrice * item.quantity)}</div>

                          <div className="bw-item__undo" style={{ display: 'flex', justifyContent: 'flex-end' }}>
                            {edited && (
                              <button
                                onClick={() => p.onRevertItem(d.id, item.id)}
                                title={t('Reverter ao valor Pato + Bravo')}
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
                    <span style={{ ...labelStyle, color: STONE_SOFT }}>{t('Composição')}</span>
                    <Swatch color={C_MATERIAL} label={t('Materiais')} value={eur(split.material)} />
                    <Swatch color={C_LABOR} label={t('Mão de obra')} value={eur(split.labor)} />
                    <Swatch color={C_OVERHEAD} label={t('Indiretos')} value={eur(split.overhead)} />
                  </div>
                  <button
                    onClick={p.onGoToProposals}
                    style={{ border: 'none', background: 'transparent', cursor: 'pointer', font: `500 13px ${F_BODY}`, color: INK, display: 'flex', alignItems: 'center', gap: 6, padding: 0 }}
                  >
                    {nProposals > 0
                      ? `${nProposals} ${nProposals === 1 ? t('proposta recebida') : t('propostas recebidas')}`
                      : t('Ainda sem propostas')}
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
  onRequestQuotes: () => void;
  onAddProposal: (divisionId: string) => void;
  onEditProposal: (id: string) => void;
  onDeleteProposal: (id: string) => void;
  /** Abre uma proposta recebida pelo link ou em PDF */
  onShowProposal: (id: string) => void;
  onDownloadAttachment: (id: string) => void;
}

function ProposalsTab(p: ProposalsTabProps) {
  const [comparison, setComparison] = useState<{ divisionId: string; a: string; b: string } | null>(null);
  // Posição do menu "mais opções" em coordenadas de ecrã (não relativas à linha) —
  // o menu é desenhado num portal para `body`, para não ficar cortado pelo
  // `overflow: hidden` do cartão da divisão (usado para arredondar os cantos).
  const [menuAnchor, setMenuAnchor] = useState<{ id: string; top: number; right: number } | null>(null);

  /** melhor combinação: proposta completa mais baixa por divisão, simulação onde não há */
  const best = p.divisions.reduce((sum, d) => {
    const offers = p.proposals.filter(x => x.divisionId === d.id && x.isComplete);
    const cheapest = offers.length ? Math.min(...offers.map(o => o.total)) : divisionTotal(d);
    return sum + Math.min(cheapest, divisionTotal(d));
  }, 0);
  const vsSim = deviation(p.simulationTotal, best);
  const vsBudget = p.targetBudget > 0
    ? `${t(best <= p.targetBudget ? 'dentro do budget de' : 'acima do budget de')} ${eur(p.targetBudget)}`
    : t('sem budget definido');

  const forProject = p.proposals.filter(x => !x.divisionId);
  const menuOffer = p.proposals.find(o => o.id === menuAnchor?.id);
  const pickFromMenu = (action: (id: string) => void) => () => {
    setMenuAnchor(null);
    action(menuOffer!.id);
  };

  const renderOffer = (o: ContractorProposal, { isBest = false, onCompare }: { isBest?: boolean; onCompare?: () => void }) => {
    const dv = deviation(o.baseline, o.total);
    return (
      <div key={o.id} className="bw-offer">
        <div className="bw-offer__who">
          <span className="bw-offer__mark" aria-hidden="true">{initials(o.contractorName)}</span>
          <div style={{ minWidth: 0 }}>
            <div className="bw-offer__name">{o.contractorName}</div>
            <div style={{ marginTop: 2, font: `400 11px ${F_MONO}`, color: STONE_SOFT }}>{o.meta}</div>
            {o.notes.map(note => <div key={note} className="bw-offer__note">{note}</div>)}
          </div>
          {isBest && <span className="bw-tag">{t('mais baixa')}</span>}
        </div>
        <div className="bw-offer__total">{eur(o.total)}</div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ font: `600 14px ${F_BODY}`, color: dv.color, fontVariantNumeric: 'tabular-nums' }}>{dv.label}</div>
          <div style={{ marginTop: 2, font: `400 11px ${F_MONO}`, color: STONE_SOFT }}>{dv.pctLabel} {t('vs. simulação')}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
          {onCompare
            ? <button className="bw-pill bw-pill--action" onClick={onCompare}>{t('Comparar alíneas')}</button>
            : o.responses && <button className="bw-pill bw-pill--action" onClick={() => p.onShowProposal(o.id)}>{t('Ver proposta')}</button>}
          <button
            onClick={e => {
              const rect = e.currentTarget.getBoundingClientRect();
              setMenuAnchor(cur => (cur?.id === o.id ? null : { id: o.id, top: rect.bottom + 6, right: window.innerWidth - rect.right }));
            }}
            title={t('Mais opções')}
            className="tap-area"
            style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 6, display: 'flex', color: STONE_SOFT }}
          >
            <Icon.More />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {p.proposals.length === 0 && (
        <div className="bw-stack bw-ask">
          <div>
            <strong>{t('Ainda não tem orçamentos de empreiteiros?')}</strong>
            <p>{t('Envie-lhes a lista de trabalhos desta obra, sem os seus preços, por link ou PDF.')}</p>
          </div>
          <button className="btn btn-primary" onClick={p.onRequestQuotes}>{t('Pedir orçamentos')}</button>
        </div>
      )}
      <div className="bw-stack bw-best">
        <div>
          <div style={labelStyle}>{t('Melhor combinação de propostas')}</div>
          <div className="bw-best__line">
            <strong>{eur(best)}</strong>
            <span style={{ fontWeight: 600, color: vsSim.color }}>{vsSim.label} {t('vs. simulação')}</span>
            <span>· {vsBudget}</span>
          </div>
        </div>
        <p>
          {t('A proposta completa mais baixa de cada divisão. Onde ainda não há, entra o valor da simulação Pato + Bravo.')}
        </p>
      </div>

      {forProject.length > 0 && (
        <section className="bw-whole" aria-labelledby="bw-whole">
          <div className="bw-whole__head">
            <h2 id="bw-whole">{t('Propostas para a obra')}</h2>
            <p>{t('Valores sem IVA, comparados com a estimativa das mesmas divisões.')}</p>
          </div>
          {forProject.map(o => renderOffer(o, {}))}
        </section>
      )}

      {p.divisions.map((d, di) => {
        const offers = p.proposals.filter(x => x.divisionId === d.id);
        const simTotal = divisionTotal(d);
        const complete = offers.filter(o => o.isComplete);
        const cheapest = complete.length >= 2 ? Math.min(...complete.map(o => o.total)) : null;
        const open = comparison?.divisionId === d.id ? comparison : null;

        return (
          <div key={d.id} style={{ background: 'var(--paper, #fff)', border: `1px solid ${LINE}`, borderRadius: CARD_RADIUS, overflow: 'hidden' }}>
            <div className="bw-div" style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0,1fr) auto', alignItems: 'center', gap: 16, padding: '15px 24px', borderBottom: `1px solid ${LINE}` }}>
              <div style={{ width: 30, height: 30, borderRadius: 'var(--radius-sm)', background: CLAY, display: 'flex', alignItems: 'center', justifyContent: 'center', font: `700 12px ${F_MONO}`, color: '#fff' }}>{di + 1}</div>
              <div className="bw-div__name" style={{ minWidth: 0 }}>
                <h2 className="bw-title" style={DIVISION_FONT}>{d.label}</h2>
                <div style={{ marginTop: 4, font: `400 11px ${F_MONO}`, color: STONE_SOFT }}>
                  {offers.length === 0 ? t('sem propostas') : `${offers.length} ${offers.length === 1 ? t('proposta') : t('propostas')}`}
                </div>
              </div>
              <div className="bw-div__total" style={{ textAlign: 'right' }}>
                <div className="bw-sim-label" style={{ ...labelStyle, color: STONE_SOFT }}>{t('Simulação Pato + Bravo')}</div>
                <div style={{ marginTop: 3, font: `700 20px ${F_DISPLAY}`, letterSpacing: '-0.03em', color: STONE, fontVariantNumeric: 'tabular-nums' }}>{eur(simTotal)}</div>
              </div>
            </div>

            {offers.map(o => renderOffer(o, {
              isBest: cheapest != null && o.isComplete && o.total === cheapest && o.total < simTotal,
              onCompare: o.itemTotals && (() => {
                const other = offers.find(x => x.id !== o.id && x.itemTotals);
                setComparison({ divisionId: d.id, a: o.id, b: other?.id ?? SIM_KEY });
              }),
            }))}

            {open && (
              <LineItemComparison
                division={d}
                offers={offers.filter(o => o.itemTotals)}
                selection={open}
                onSelect={(side, key) => setComparison(c => (c ? { ...c, [side]: key, ...(c[side === 'a' ? 'b' : 'a'] === key ? { [side === 'a' ? 'b' : 'a']: c[side] } : {}) } : c))}
                onClose={() => setComparison(null)}
              />
            )}

            <button className="bw-more" onClick={() => p.onAddProposal(d.id)}>
              <span><Icon.StepPlus /></span>
              {offers.length === 0 ? t('Adicionar proposta') : t('Adicionar outra proposta')}
            </button>
          </div>
        );
      })}

      {menuAnchor && menuOffer && createPortal(
        <>
          <div onClick={() => setMenuAnchor(null)} style={{ position: 'fixed', inset: 0, zIndex: 200 }} />
          <div style={{ position: 'fixed', top: menuAnchor.top, right: menuAnchor.right, background: 'var(--paper, #fff)', border: `1px solid ${LINE}`, borderRadius: 'var(--radius)', boxShadow: '0 14px 32px -10px rgba(26,26,24,0.25)', overflow: 'hidden', minWidth: 172, zIndex: 201 }}>
            {menuOffer.responses
              ? <button className="bw-menu" onClick={pickFromMenu(p.onShowProposal)}><Icon.Eye /> {t('Ver proposta')}</button>
              : <button className="bw-menu" onClick={pickFromMenu(p.onEditProposal)}><Icon.Edit /> {t('Editar proposta')}</button>}
            {menuOffer.attachment && <button className="bw-menu" onClick={pickFromMenu(p.onDownloadAttachment)}><Icon.Download /> {t('Descarregar anexo')}</button>}
            <button className="bw-menu bw-menu--danger" onClick={pickFromMenu(p.onDeleteProposal)}><Icon.Trash /> {t('Eliminar proposta')}</button>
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
  selection: { divisionId: string; a: string; b: string };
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
    { key: SIM_KEY, label: t('Simulação Pato + Bravo'), initials: 'PB', total: divisionTotal(division) },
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

  const compareItem = (item: BudgetItem) => {
    const va = mA[item.id] ?? null;
    const vb = mB[item.id] ?? null;
    if (va == null || vb == null) {
      return { item, va, vb, both: false, diffLabel: `${t('só')} ${va != null ? A.initials : B.initials}`, diffColor: STONE, tag: '' };
    }
    const diff = va - vb;
    if (Math.abs(diff) < 0.5) return { item, va, vb, both: true, diffLabel: t('igual'), diffColor: STONE, tag: '' };
    return { item, va, vb, both: true, diffLabel: `− ${eur(Math.abs(diff))}`, diffColor: GREEN, tag: diff > 0 ? B.initials : A.initials, winner: diff > 0 ? 'b' : 'a' };
  };

  const rows = division.budget.sections.map(s => ({ title: s.title, items: s.items.map(compareItem) }));
  const compared = rows.flatMap(s => s.items);
  const extraOf = (key: string) => offers.find(o => o.id === key)?.extraTotal ?? 0;
  const [extraA, extraB] = [extraOf(A.key), extraOf(B.key)];
  const totalA = compared.reduce((sum, r) => sum + (r.va ?? 0), extraA);
  const totalB = compared.reduce((sum, r) => sum + (r.vb ?? 0), extraB);
  const winsA = compared.filter(r => r.winner === 'a').length;
  const winsB = compared.filter(r => r.winner === 'b').length;
  const gaps = compared.filter(r => !r.both).length;

  const totalDiff = Math.abs(totalA - totalB) < 0.5
    ? t('totais iguais')
    : `${eur(Math.abs(totalA - totalB))} ${t('de diferença')}`;

  return (
    <div className="bw-cmp" role="region" aria-label={t('Comparação alínea a alínea')}>
      <div className="bw-cmp__bar">
        <div className="bw-cmp__pick">
          <ProposalPicker label={t('Primeira proposta a comparar')} value={A.key} options={options} onChange={k => onSelect('a', k)} />
          <span>vs.</span>
          <ProposalPicker label={t('Segunda proposta a comparar')} value={B.key} options={options} onChange={k => onSelect('b', k)} />
        </div>
        <p>{A.initials} {t('mais baixa em')} {winsA} {winsA === 1 ? t('alínea') : t('alíneas')} · {B.initials} {t('em')} {winsB}</p>
        <button className="bw-cmp__close" onClick={onClose} title={t('Fechar comparação')} aria-label={t('Fechar comparação')}><Icon.Close /></button>
      </div>

      <div className="bw-cmp__row bw-cmp__row--head">
        <div>{t('Alínea')}</div>
        <div>{t('Quant')}</div>
        <div>{A.initials}</div>
        <div>{B.initials}</div>
        <div>{t('Diferença')}</div>
      </div>

      {rows.map(section => (
        <div key={section.title}>
          <div className="bw-cmp__sec"><span>{section.title}</span></div>
          {section.items.map(r => (
            <div key={r.item.id} className="bw-cmp__row">
              <div>{r.item.name}</div>
              <div>{qtyFmt(r.item.quantity)} {unitLabel(r.item.unit)}</div>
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

      {extraA + extraB > 0 && (
        <div className="bw-cmp__row">
          <div>{t('Trabalhos acrescentados pelo empreiteiro')}</div>
          <div />
          {extraA > 0 ? <CompareValue value={extraA} isLower={false} /> : <div />}
          {extraB > 0 ? <CompareValue value={extraB} isLower={false} /> : <div />}
          <div />
        </div>
      )}

      <div className="bw-cmp__row bw-cmp__row--total">
        <div>{t('Total da divisão')}</div>
        <div />
        <div>{eur(totalA)}</div>
        <div>{eur(totalB)}</div>
        <div>{totalDiff}</div>
      </div>

      {gaps > 0 && (
        <div className="bw-cmp__note">
          <Icon.Alert />
          {gaps} {gaps === 1 ? t('alínea não está') : t('alíneas não estão')} {t('nos dois lados — confirme o âmbito antes de decidir.')}
        </div>
      )}
    </div>
  );
}

function CompareValue({ value, isLower }: { value: number | null; isLower: boolean }) {
  if (value == null) return <div className="bw-cmp__none">{t('não inclui')}</div>;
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
          <label className="bw-side__heading" htmlFor="bw-target">{t('Quanto quer gastar?')}</label>
          <div className="bw-target__row">
            <div className="bw-target__field">
              <input
                id="bw-target"
                type="text"
                inputMode="decimal"
                autoFocus={target > 0}
                placeholder={t('Ex.: 30 000')}
                value={draft ?? ''}
                onFocus={e => e.target.select()}
                onChange={e => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={e => { if (e.key === 'Escape') setDraft(null); }}
              />
              <span>€</span>
            </div>
            <button type="submit" className="bw-pill">{t('Definir')}</button>
          </div>
        </form>
      ) : (
        <div className={diff < 0 ? 'bw-target--over' : diff > 0 ? 'bw-target--under' : undefined}>
          <div className="bw-target__bar">
            <div style={{ width: `${share}%` }} />
            {diff !== 0 && <div />}
          </div>
          <div className="bw-target__set">
            <strong>{diff === 0 ? t('Mesmo no limite') : diff > 0 ? t('Sobram {{value}}', { value: eur(diff) }) : `${eur(-diff)} ${t('acima')}`}</strong>
            <div>
              <span>{t('Budget')}</span>
              <button className="bw-pill" aria-label={t('Alterar o budget: {{value}}', { value: eur(target) })} onClick={() => setDraft(grouper.format(target))}>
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
    { label: t('Materiais'), value: split.material, tint: '#d5dce3' },
    { label: t('Mão de obra'), value: split.labor, tint: '#d4dfd6' },
    { label: t('Indiretos'), value: split.overhead, tint: '#e3dfda' },
  ];

  return (
    <div className="bw-side__block bw-side__split">
      <div className="bw-side__heading">{t('Como se divide o custo')}</div>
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
const DIVISION_FONT: React.CSSProperties = { font: `600 18px/1.1 ${F_DISPLAY}`, letterSpacing: '-0.025em', color: INK };

interface EditableNameProps {
  as?: 'h1' | 'h2';
  name: string;
  font: React.CSSProperties;
  editLabel: string;
  fieldLabel: string;
  maxLength: number;
  onChange: (name: string) => void;
  /** o que mostrar em vez do nome simples */
  children?: React.ReactNode;
}

function EditableName({ as: Tag = 'h2', name, font, editLabel, fieldLabel, maxLength, onChange, children }: EditableNameProps) {
  const [draft, setDraft] = useState<string | null>(null);

  if (draft === null) {
    return (
      <Tag className="bw-title" style={font}>
        {children ?? name}
        <button type="button" className="bw-title__edit" onClick={() => setDraft(name)} aria-label={editLabel} title={editLabel}>
          <Icon.Rename />
        </button>
      </Tag>
    );
  }

  return (
    <div className="bw-title" style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
      <div className="bw-title__field">
        <span aria-hidden style={{ ...font, whiteSpace: 'pre' }}>{draft}</span>
        <input
          aria-label={fieldLabel}
          autoFocus
          maxLength={maxLength}
          value={draft}
          onFocus={e => e.target.select()}
          onChange={e => setDraft(e.target.value)}
          onBlur={() => { onChange(draft); setDraft(null); }}
          onKeyDown={e => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') setDraft(null);
          }}
          style={{ ...font, lineHeight: 1.25 }}
        />
      </div>
      <span style={{ font: `400 11px ${F_MONO}`, color: STONE_SOFT }}>{draft.length}/{maxLength}</span>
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
      <span style={{ fontFamily: F_DISPLAY, fontWeight: 600, letterSpacing: '-0.01em', whiteSpace: 'nowrap', color: active ? INK : STONE }}>{label}</span>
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
  Eye: () => svg(<><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="3" /></>, 13, 2),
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
