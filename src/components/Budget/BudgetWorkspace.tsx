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
import DivisionPlan from './DivisionPlan';
import { unitLabel } from '../../utils/units';
import QuantityStepper, { NumberInput } from '../QuantityStepper';
import { parseNum, qtyFmt } from '../../utils/numbers';
import { t } from '../../i18n';
import { sectionTotal, sectionsTotal } from '../../utils/budgetTotal';
import { countProposals, type ContractorProposal } from '../../utils/proposals';
import { changeAndShow, changeInPlace } from '../../utils/scroll';

// ─── Tipos públicos ──────────────────────────────────────────────────────────

export type BudgetTab = 'simulacoes' | 'orcamentos';

export interface BudgetWorkspaceProps {
  tab: BudgetTab;
  onTabChange: (tab: BudgetTab) => void;
  projectTitle: string;
  onProjectTitleChange: (title: string) => void;
  divisions: ProjectDivision[];
  divisionIcon: (division: ProjectDivision) => string | undefined;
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
  onAddProposal: () => void;
  onEditProposal: (id: string) => void;
  onDeleteProposal: (id: string) => void;
  /** Falta saber o IVA desta proposta */
  onSetVat: (id: string) => void;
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
    tab, onTabChange: setTab, onDownloadPdf, onRequestQuotes, onBack, onAddProposal, onEditProposal, onDeleteProposal, onSetVat,
  onShowProposal, onDownloadAttachment,
  } = props;

  const [openDivision, setOpenDivision] = useState<number | null>(0);
  const [showComposition, setShowComposition] = useState(false);

  useEffect(() => { window.scrollTo(0, 0); }, []);

  const grandTotal = useMemo(() => divisions.reduce((t, d) => t + divisionTotal(d), 0), [divisions]);
  const lowestProposal = Math.min(...proposals.filter(o => o.isComplete && (!o.divisionId || divisions.length === 1)).map(o => o.total));
  const showsProposal = tab === 'orcamentos' && Number.isFinite(lowestProposal);
  const sideTotal = showsProposal ? lowestProposal : grandTotal;
  const target = targetBudget ?? 0;
  const needsSave = !isSaved || pendingCount > 0;
  const saveLabel = isSaving ? t('A guardar…') : isSaved ? t('Guardar alterações') : t('Guardar orçamento');
  const addAction = tab === 'orcamentos'
    ? { label: t('Adicionar proposta'), run: onAddProposal }
    : { label: t('Adicionar divisão'), run: onAddDivision };
  const unsavedDiff = pendingCount > 0 ? Math.round(grandTotal) - Math.round(savedTotal) : 0;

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
              divisionIcon={props.divisionIcon}
              openDivision={openDivision}
              onToggleDivision={k => setOpenDivision(prev => (prev === k ? null : k))}
              showComposition={showComposition}
              onShowComposition={setShowComposition}
              editedItemIds={editedItemIds}
              onDivisionNameChange={props.onDivisionNameChange}
              onQuantityChange={props.onQuantityChange}
              onMaterialChange={props.onMaterialChange}
              onRevertItem={props.onRevertItem}
              onGoToProposals={id => changeAndShow(() => setTab('orcamentos'), `.bw-offers[data-division="${id}"]`, { block: 'start', jumps: true })}
              proposals={proposals}
            />
          ) : (
            <ProposalsTab
              divisions={divisions}
              divisionIcon={props.divisionIcon}
              proposals={proposals}
              targetBudget={target}
              simulationTotal={grandTotal}
              onRequestQuotes={onRequestQuotes}
              onAddProposal={onAddProposal}
              onEditProposal={onEditProposal}
              onDeleteProposal={onDeleteProposal}
              onSetVat={onSetVat}
              onShowProposal={onShowProposal}
              onDownloadAttachment={onDownloadAttachment}
            />
          )}
        </div>

        <aside className={`bw-side${tab === 'orcamentos' ? ' bw-side--proposals' : ''}${needsSave ? ' bw-side--unsaved' : ''}`}>
          <div className="bw-side__top">
            <div className="bw-side__total">
              <div>
                <span>{showsProposal ? t('Proposta mais baixa') : t('Total estimado')}<small>{t('com IVA')}</small></span>
                {unsavedDiff !== 0 && !showsProposal && <span>{unsavedDiff > 0 ? '+' : '−'}{eur(Math.abs(unsavedDiff))} {t('por guardar')}</span>}
              </div>
              <strong style={{ fontSize: grandTotal >= 999_999.5 ? 42 : undefined }}>{eur(sideTotal)}</strong>
            </div>
            <TargetBudget target={target} total={sideTotal} onChange={onTargetBudgetChange} />
          </div>
          <CostSplit divisions={divisions} title={showsProposal ? t('Como se divide a estimativa') : t('Como se divide o custo')} />
          <div className="bw-side__block bw-actions">
            <button onClick={addAction.run}><span><Icon.StepPlus /></span>{addAction.label}</button>
            <button onClick={onDownloadPdf}><span><Icon.Download /></span>{t('Descarregar PDF')}</button>
          </div>
          <div className="bw-side__block bw-quotes">
            <button className="btn btn-primary btn--full" onClick={onRequestQuotes}>{t('Pedir orçamentos')}</button>
            <p>{t('Envie a lista de trabalhos a empreiteiros, sem os seus preços.')}</p>
          </div>
          <div className={`bw-save${needsSave ? '' : ' bw-save--idle'}`}>
            <strong className="bw-side__mini"><span>{t('Total estimado')}</span>{eur(grandTotal)}</strong>
            {needsSave && (
              <>
                <button className="btn btn-primary" onClick={onSave} disabled={isSaving}>
                  {saveLabel}
                </button>
                {pendingCount > 0 && <button className="bw-save__discard" onClick={onDiscard} disabled={isSaving}>{t('Descartar')}</button>}
              </>
            )}
          </div>
          <div className="bw-bar">
            {needsSave && (
              <div className="bw-bar__total">
                <span>{t('Total estimado')}</span>
                <strong>{eur(grandTotal)}</strong>
                {pendingCount > 0 && <button className="bw-save__discard" onClick={onDiscard} disabled={isSaving}>{t('Descartar')}</button>}
              </div>
            )}
            {needsSave
              ? <button className="btn btn-primary" onClick={onSave} disabled={isSaving}>{saveLabel}</button>
              : <button className="btn btn-primary" onClick={onRequestQuotes}>{t('Pedir orçamentos')}</button>}
            <button className="bw-bar__icon" aria-label={addAction.label} title={addAction.label} onClick={addAction.run}><Icon.StepPlus /></button>
            <button className="bw-bar__icon" aria-label={t('Descarregar PDF')} title={t('Descarregar PDF')} onClick={onDownloadPdf}><Icon.Download /></button>
          </div>
        </aside>
      </div>
    </div>
  );
}

// ─── Separador: Simulação ────────────────────────────────────────────────────

interface SimulationTabProps {
  divisions: ProjectDivision[];
  divisionIcon: (division: ProjectDivision) => string | undefined;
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
  onGoToProposals: (divisionId: string) => void;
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
          <div key={d.id} className="bw-card" data-open={isOpen || undefined} style={{ background: 'var(--paper, #fff)', border: `1px solid ${LINE}`, borderRadius: CARD_RADIUS }}>
            <div
              className="bw-div"
              style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'auto minmax(0,1fr) auto auto', alignItems: 'center', gap: 16, padding: '15px 24px' }}
            >
              <DivisionPlan icon={p.divisionIcon(d)} />
              <div className="bw-div__name" style={{ minWidth: 0 }}>
                <EditableName
                  name={d.label}
                  font={DIVISION_FONT}
                  editLabel={t('Mudar o nome da divisão: {{name}}', { name: d.label })}
                  fieldLabel={t('Nome da divisão')}
                  maxLength={MAX_DIVISION_NAME}
                  onChange={name => p.onDivisionNameChange(d.id, name)}
                >
                  <button type="button" className="bw-div__toggle" aria-expanded={isOpen} onClick={e => changeInPlace(e.currentTarget.closest<HTMLElement>('.bw-card'), () => p.onToggleDivision(di), !isOpen)}>{d.label}</button>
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
                    <span className="bw-cmp-narrow">{p.showComposition ? t('Esconder composição do preço') : t('Ver composição do preço')}</span>
                    <span className={p.showComposition ? undefined : 'bw-cmp-narrow'} style={{ width: 17, height: 17, borderRadius: 5, flexShrink: 0, background: CLAY, padding: 4 }}>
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
                <div className="bw-stack bw-costs" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24, padding: '14px 24px', background: PAPER_WARM, borderTop: '1px solid rgba(26,26,24,0.08)' }}>
                  <div className="bw-swatches" style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                    <span style={{ ...labelStyle, color: STONE_SOFT }}>{t('Composição')}</span>
                    <Swatch color={C_MATERIAL} label={t('Materiais')} value={eur(split.material)} />
                    <Swatch color={C_LABOR} label={t('Mão de obra')} value={eur(split.labor)} />
                    <Swatch color={C_OVERHEAD} label={t('Indiretos')} value={eur(split.overhead)} />
                  </div>
                  <button
                    onClick={() => p.onGoToProposals(d.id)}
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
  divisionIcon: (division: ProjectDivision) => string | undefined;
  proposals: ContractorProposal[];
  targetBudget: number;
  simulationTotal: number;
  onRequestQuotes: () => void;
  onAddProposal: () => void;
  onEditProposal: (id: string) => void;
  onDeleteProposal: (id: string) => void;
  /** Falta saber o IVA desta proposta */
  onSetVat: (id: string) => void;
  /** Abre uma proposta recebida pelo link ou em PDF */
  onShowProposal: (id: string) => void;
  onDownloadAttachment: (id: string) => void;
}

function ProposalsTab(p: ProposalsTabProps) {
  const [comparison, setComparison] = useState<{ divisionId: string; a: string; b: string } | null>(null);
  const [shownComment, setShownComment] = useState<string | null>(null);
  // Posição do menu "mais opções" em coordenadas de ecrã (não relativas à linha) —
  // o menu é desenhado num portal para `body`, para não ficar cortado pelo
  // `overflow: hidden` do cartão da divisão (usado para arredondar os cantos).
  const [menuAnchor, setMenuAnchor] = useState<{ id: string; top: number; right: number } | null>(null);

  const picked = p.divisions.map(d => p.proposals
    .filter(x => x.divisionId === d.id && x.isComplete)
    .reduce<ContractorProposal | null>((low, o) => (!low || o.total < low.total ? o : low), null));
  /** As alíneas para toda a obra pagam-se uma vez por proposta escolhida */
  const generalTotal = [...new Map(picked.flatMap(o => (o?.responses ? [[o.responses[0].id, o.generalTotal ?? 0] as const] : []))).values()]
    .reduce((a, b) => a + b, 0);
  const combined = p.divisions.reduce((sum, d, i) => sum + (picked[i]?.total ?? divisionTotal(d)), generalTotal);
  const simulated = picked.filter(o => !o).length;

  const byPrice = (a: ContractorProposal, b: ContractorProposal) => Number(b.isComplete) - Number(a.isComplete) || a.total - b.total;
  const lowestOf = (offers: ContractorProposal[]) => {
    const complete = offers.filter(o => o.isComplete);
    return complete.length > 1 ? complete[0] : undefined;
  };
  const tones = contractorTones(p.proposals);
  const mark = (name: string) => <ContractorMark name={name} tone={tones.get(name)} />;
  const forProject = p.proposals.filter(x => !x.divisionId).sort(byPrice);
  const lowest = lowestOf(forProject);
  const cheapest = forProject.find(o => o.isComplete);
  const showsCombined = p.divisions.length > 1 && simulated < p.divisions.length && (!cheapest || Math.round(combined) < Math.round(cheapest.total));
  const withGeneral = forProject.filter(o => o.extras.length > 0 && !o.vatMissing);
  const isPart = (o: ContractorProposal) => !!o.partOf;
  const menuOffer = p.proposals.find(o => o.id === menuAnchor?.id);
  const pickFromMenu = (action: (id: string) => void) => () => {
    setMenuAnchor(null);
    action(menuOffer!.id);
  };

  const renderOffer = (o: ContractorProposal, isLowest: boolean) => (
    <div key={o.id} data-offer={o.id} className={`bw-offer${o.isComplete ? '' : ' bw-offer--part'}`}>
      {!isPart(o) && (
        <button type="button" className="bw-offer__open" aria-label={t('Abrir a proposta de {{name}}', { name: o.contractorName })} onClick={() => (o.responses ? p.onShowProposal : p.onEditProposal)(o.id)}>
          <Icon.PickerDown />
        </button>
      )}
      {mark(o.contractorName)}
      <div className="bw-offer__who">
        <div className="bw-offer__name">{o.contractorName}</div>
        {o.notes.map(note => <div key={note} className="bw-offer__note">{note}</div>)}
        {o.comment && (
          <button type="button" className="btn btn-ghost bw-offer__peek" aria-expanded={shownComment === o.id} onClick={() => changeAndShow(() => setShownComment(id => (id === o.id ? null : o.id)), `[data-offer="${o.id}"]`)}>
            <span className="bw-offer__long">{t('Observações do empreiteiro')}</span>
            <span className="bw-offer__short">{t('Observações')}</span>
            <Icon.PickerDown />
          </button>
        )}
      </div>
      <div className="bw-offer__total">
        {isLowest && <span className="bw-tag">{t('mais baixa')}</span>}
        {o.vatMissing && <span className="bw-tag bw-tag--warn">{t(o.vatMissing)}</span>}
        <span>{eur(o.total)}</span>
      </div>
      {!isPart(o) && (
        <div className="bw-offer__do">
          {o.vatMissing && !o.responses?.[0].link_id && <button className="bw-pill bw-pill--action" onClick={() => p.onSetVat(o.id)}>{t('Indicar IVA')}</button>}
          {!(o.vatMissing && !o.responses?.[0].link_id) && o.responses && <button className="bw-pill bw-pill--action" onClick={() => p.onShowProposal(o.id)}>{t('Ver proposta')}</button>}
          {!o.vatMissing && !o.responses && <button className="bw-pill bw-pill--action" onClick={() => p.onEditProposal(o.id)}>{t('Editar')}</button>}
          <button
            onClick={e => {
              const rect = e.currentTarget.getBoundingClientRect();
              setMenuAnchor(cur => (cur?.id === o.id ? null : { id: o.id, top: rect.bottom + 6, right: window.innerWidth - rect.right }));
            }}
            title={t('Mais opções')}
            className="tap-area bw-offer__more"
          >
            <Icon.More />
          </button>
        </div>
      )}
      {o.comment && shownComment === o.id && <p className="bw-offer__comment">{o.comment}</p>}
    </div>
  );

  const addProposal = (
    <button className="bw-more" onClick={p.onAddProposal}>
      <span><Icon.StepPlus /></span>
      {t('Adicionar proposta')}
    </button>
  );

  const reference = (label: string, total: number) => (
    <div className="bw-offer bw-offer--sim">
      <div className="bw-offer__who">{label}</div>
      <div className="bw-offer__total">{eur(total)}</div>
    </div>
  );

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
      {p.divisions.length > 1 && (
        <section className="bw-offers bw-offers--whole" aria-labelledby="bw-whole">
          <div className="bw-offers__head">
            <h2 id="bw-whole">{t('Preço da obra')}</h2>
            <span>{t('com IVA')}</span>
          </div>
          {forProject.map(o => renderOffer(o, o === lowest))}
          {showsCombined && (
            <div className="bw-offer">
              <div className="bw-offer__who">
                <div className="bw-offer__name">{t('Juntando a mais baixa de cada divisão')}</div>
                {simulated > 0 && <div className="bw-offer__note">{t('Com o valor da simulação nas divisões sem proposta: {{n}}', { n: simulated })}</div>}
              </div>
              <div className="bw-offer__total">{eur(combined)}</div>
            </div>
          )}
          {reference(t('A sua estimativa'), p.simulationTotal)}
          {addProposal}
        </section>
      )}

      {p.divisions.length > 1 && p.proposals.length > 0 && <div className="bw-offers__label">{t('Por divisão')}</div>}

      {(p.divisions.length === 1 || p.proposals.length > 0) && p.divisions.map(d => {
        const offers = p.proposals.filter(x => x.divisionId === d.id).sort(byPrice);
        const comparable = offers.filter(o => o.itemTotals && !o.vatMissing);
        const open = comparison?.divisionId === d.id ? comparison : null;

        return (
          <section key={d.id} className={`bw-offers${open ? ' bw-offers--open' : ''}`} data-division={d.id} aria-label={d.label}>
            <div className="bw-offers__head">
              <h2>{p.divisions.length > 1 && <DivisionPlan icon={p.divisionIcon(d)} />}<span>{d.label}</span>{p.divisions.length === 1 && <small>{t('com IVA')}</small>}</h2>
              {comparable.length > 0 && (
                <button
                  className="bw-pill bw-pill--action"
                  aria-expanded={!!open}
                  aria-label={open ? t('Fechar comparação') : undefined}
                  onClick={e => changeInPlace(
                    e.currentTarget.closest('section'),
                    () => setComparison(open ? null : { divisionId: d.id, a: comparable[0].id, b: comparable[1]?.id ?? SIM_KEY }),
                    !open,
                    { phoneOnly: false },
                  )}
                >
                  {open ? <><span className="bw-cmp-wide">{t('Fechar comparação')}</span><span className="bw-cmp-narrow">{t('Fechar')}</span></> : t('Comparar alíneas')}
                </button>
              )}
            </div>
            {open ? (
              <LineItemComparison
                division={d}
                tones={tones}
                offers={comparable}
                selection={open}
                onSelect={(side, key) => setComparison(c => (c ? { ...c, [side]: key, ...(c[side === 'a' ? 'b' : 'a'] === key ? { [side === 'a' ? 'b' : 'a']: c[side] } : {}) } : c))}
              />
            ) : (
              <>
                {offers.map(o => renderOffer(o, o === lowestOf(offers)))}
                {reference(t('A sua estimativa'), divisionTotal(d))}
              </>
            )}
            {p.divisions.length === 1 && addProposal}
          </section>
        );
      })}

      {withGeneral.length > 0 && (
        <section className="bw-offers" aria-labelledby="bw-general">
          <div className="bw-offers__head"><h2 id="bw-general"><span className="bw-offers__num"><Icon.StepPlus /></span><span>{t('Custos gerais da obra')}</span></h2></div>
          {withGeneral.flatMap(o => o.extras.map((e, i) => (
            <div key={`${o.id}:${i}`} className="bw-offer">
              {mark(o.contractorName)}
              <div className="bw-offer__who">
                <div className="bw-offer__name">{e.name}</div>
                <div className="bw-offer__note">{t('Acrescentado por {{name}}, sem valor na estimativa', { name: o.contractorName })}</div>
              </div>
              <div className="bw-offer__total">{eur(e.total)}</div>
            </div>
          )))}
        </section>
      )}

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
  tones: Map<string, string>;
  division: ProjectDivision;
  offers: ContractorProposal[];
  selection: { divisionId: string; a: string; b: string };
  onSelect: (side: 'a' | 'b', key: string) => void;
}

interface PickerProps {
  label: string;
  value: string;
  options: { key: string; label: string; tone?: string; total: number }[];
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
        className="bw-picker"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`${label}: ${selected?.label}`}
        onClick={open}
      >
        {selected?.tone && <ContractorMark name={selected.label} tone={selected.tone} />}
        <span className="bw-picker__name">{selected?.label}</span>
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

interface Amount {
  /** Vazio quando não inclui nenhuma das alíneas */
  value: number | null;
  missing: number;
}

export function LineItemComparison({ division, tones, offers, selection, onSelect }: ComparisonProps) {
  const estimate = divisionTotal(division);
  const options = [
    ...offers.map(o => ({ key: o.id, label: o.contractorName, tone: tones.get(o.contractorName), total: o.total })),
    { key: SIM_KEY, label: t('A sua estimativa'), tone: undefined, total: estimate },
  ];
  const pick = (k: string) => options.find(o => o.key === k) ?? options[0];
  const A = pick(selection.a);
  const B = pick(selection.b) === A ? options[options.length - 1] : pick(selection.b);
  const hasEstimate = [A, B].some(side => side.key === SIM_KEY);

  const simulated = (item: BudgetItem) => item.unitPrice * item.quantity;
  const priceIn = (key: string) => {
    const itemTotals = offers.find(o => o.id === key)?.itemTotals ?? {};
    return key === SIM_KEY ? simulated : (item: BudgetItem): number | null => itemTotals[item.id] ?? null;
  };
  const priceA = priceIn(A.key);
  const priceB = priceIn(B.key);
  const amount = (items: BudgetItem[], price: (item: BudgetItem) => number | null): Amount => {
    const prices = items.map(price).filter(p => p !== null);
    return { value: prices.length > 0 ? prices.reduce((sum, p) => sum + p, 0) : null, missing: items.length - prices.length };
  };

  const sections = division.budget.sections
    .map(s => ({ title: s.title, items: s.items.filter(i => i.quantity > 0 || priceA(i) || priceB(i)) }))
    .filter(s => s.items.length > 0);
  const items = sections.flatMap(s => s.items);
  const extrasOf = (key: string) => offers.find(o => o.id === key)?.extras ?? [];
  const extrasA = extrasOf(A.key);
  const extrasB = extrasOf(B.key);
  const extraTotal = (extras: { total: number }[]) => extras.reduce((sum, e) => sum + e.total, 0);
  const withExtras = (total: Amount, extras: { total: number }[]): Amount => (
    extras.length > 0 ? { ...total, value: (total.value ?? 0) + extraTotal(extras) } : total
  );
  const totalA = withExtras(amount(items, priceA), extrasA);
  const totalB = withExtras(amount(items, priceB), extrasB);
  const lead = hasEstimate ? 0 : difference(totalA, totalB);

  const missingFrom = [{ side: A, price: priceA, others: extrasB }, { side: B, price: priceB, others: extrasA }].flatMap(({ side, price, others }) => {
    const names = [...items.filter(i => price(i) === null), ...others].map(i => i.name);
    if (names.length === 0) return [];
    return [names.length > 2
      ? t('{{name}} não inclui {{n}} alíneas.', { name: side.label, n: names.length })
      : t('{{name}} não inclui: {{items}}.', { name: side.label, items: names.join(', ') })];
  });

  const barRef = useRef<HTMLDivElement>(null);
  const [isBarShown, setIsBarShown] = useState(false);
  useEffect(() => {
    const update = () => {
      const bar = barRef.current!;
      const top = bar.getBoundingClientRect().top;
      const head = bar.previousElementSibling!.getBoundingClientRect();
      const total = bar.parentElement!.lastElementChild!.getBoundingClientRect();
      setIsBarShown(head.bottom < top - 1 && total.top > top + bar.firstElementChild!.clientHeight);
    };
    window.addEventListener('scroll', update, { capture: true, passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, []);

  const heading = (isBar: boolean) => (
    <>
      <div className="bw-cmp__name">{isBar && division.label}</div>
      <div className="bw-cmp__side">
        <ProposalPicker label={t('Primeira proposta a comparar')} value={A.key} options={options} onChange={k => onSelect('a', k)} />
        {isBar && <span>{eur(totalA.value ?? 0)}</span>}
      </div>
      <div className="bw-cmp__side">
        <ProposalPicker label={t('Segunda proposta a comparar')} value={B.key} options={options} onChange={k => onSelect('b', k)} />
        {isBar && <span>{eur(totalB.value ?? 0)}</span>}
      </div>
      <div className="bw-cmp__sim">{!hasEstimate && <>{t('A sua estimativa')}{isBar && <span>{eur(estimate)}</span>}</>}</div>
      <span className="bw-cmp__vs">vs.</span>
    </>
  );

  const notesOn = (item: BudgetItem) => [A, B].flatMap(side => {
    const note = offers.find(o => o.id === side.key)?.itemNotes?.[item.id];
    return note ? [`${initials(side.label)}: ${note}`] : [];
  }).join(' · ');

  const estimated = (value: number) => ({
    inline: !hasEstimate && <small className="bw-cmp__est">{t('estimativa {{value}}', { value: eur(value) })}</small>,
    column: <div className="bw-cmp__sim">{!hasEstimate && eur(value)}</div>,
  });

  return (
    <div className={`bw-cmp${hasEstimate ? ' bw-cmp--pair' : ''}`} role="region" aria-label={t('Comparação alínea a alínea')}>
      <div className="bw-cmp__table">
        <div className="bw-cmp__cols" aria-hidden="true"><span /><span /></div>
        <div className="bw-cmp__row bw-cmp__row--head">{heading(false)}</div>
        <div ref={barRef} className="bw-cmp__bar" data-shown={isBarShown || undefined}>
          <div className="bw-cmp__row">{heading(true)}</div>
        </div>

        {sections.map(section => {
          const a = amount(section.items, priceA);
          const b = amount(section.items, priceB);
          const sim = estimated(section.items.reduce((sum, i) => sum + simulated(i), 0));
          return (
            <div key={section.title} className="bw-cmp__part">
              <div className="bw-cmp__row bw-cmp__row--sub">
                <div className="bw-cmp__name"><h3>{section.title}</h3>{sim.inline}</div>
                <CompareAmount side={a} other={b} />
                <CompareAmount side={b} other={a} />
                {sim.column}
              </div>
              {section.items.map(item => (
                <div key={item.id} className="bw-cmp__row">
                  <div className="bw-cmp__name">
                    {item.name} <small>{qtyFmt(item.quantity)} {unitLabel(item.unit)}</small>
                    {notesOn(item) && <small className="bw-cmp__said">{notesOn(item)}</small>}
                  </div>
                  <CompareValue value={priceA(item)} />
                  <CompareValue value={priceB(item)} />
                  {estimated(simulated(item)).column}
                </div>
              ))}
            </div>
          );
        })}

        {extrasA.length + extrasB.length > 0 && (
          <div className="bw-cmp__part">
            <div className="bw-cmp__row bw-cmp__row--sub">
              <div className="bw-cmp__name"><h3>{t('Acrescentado pelo empreiteiro')}</h3></div>
              <div className="bw-cmp__val">{extrasA.length > 0 && <span>{eur(extraTotal(extrasA))}</span>}</div>
              <div className="bw-cmp__val">{extrasB.length > 0 && <span>{eur(extraTotal(extrasB))}</span>}</div>
            </div>
            {[...extrasA, ...extrasB].map((extra, i) => (
              <div key={i} className="bw-cmp__row">
                <div className="bw-cmp__name">{extra.name}</div>
                <CompareValue value={i < extrasA.length ? extra.total : null} isEstimate={A.key === SIM_KEY} />
                <CompareValue value={i < extrasA.length ? null : extra.total} isEstimate={B.key === SIM_KEY} />
                <div className="bw-cmp__sim">{!hasEstimate && <small>{t('sem valor')}</small>}</div>
              </div>
            ))}
          </div>
        )}

        <div
          className="bw-cmp__row bw-cmp__row--total"
          data-lowest={lead < 0 ? 'a' : lead > 0 ? 'b' : undefined}
          data-digits={Math.round(Math.max(totalA.value ?? 0, totalB.value ?? 0)).toFixed().length}
        >
          <div className="bw-cmp__name"><h3>{t('Total da divisão')} <small>{t('com IVA')}</small></h3>{estimated(estimate).inline}</div>
          <CompareAmount side={totalA} other={totalB} isTotal isLowest={lead < 0} />
          <CompareAmount side={totalB} other={totalA} isTotal isLowest={lead > 0} />
          {estimated(estimate).column}
        </div>
      </div>

      {missingFrom.length > 0 && (
        <div className="bw-cmp__note">
          <Icon.Alert />
          <div>{missingFrom.map(text => <p key={text}>{text}</p>)}</div>
        </div>
      )}
    </div>
  );
}

/** Entre os valores arredondados, para bater certo com os que se veem; só quando nenhum deixa alíneas de fora. */
function difference(side: Amount, other: Amount) {
  return side.missing > 0 || other.missing > 0 ? 0 : Math.round(side.value ?? 0) - Math.round(other.value ?? 0);
}

function CompareValue({ value, isEstimate }: { value: number | null; isEstimate?: boolean }) {
  return <div className="bw-cmp__val">{value === null ? <small>{isEstimate ? t('sem valor') : t('não inclui')}</small> : <span>{eur(value)}</span>}</div>;
}

function CompareAmount({ side, other, isTotal, isLowest }: { side: Amount; other: Amount; isTotal?: boolean; isLowest?: boolean }) {
  if (side.value === null) return <CompareValue value={null} />;
  const diff = difference(side, other);
  return (
    <div className={`bw-cmp__val${diff > 0 || side.missing > 0 ? ' bw-cmp__val--muted' : ''}`}>
      <span>{eur(side.value)}</span>
      {diff > 0 && <small>+{eur(diff)}</small>}
      {isLowest && <span className="bw-tag">{t('mais baixa')}</span>}
      {isTotal && side.missing > 0 && (
        <small className="bw-cmp__missing">{side.missing === 1 ? t('falta 1 alínea') : t('faltam {{n}} alíneas', { n: side.missing })}</small>
      )}
    </div>
  );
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

function CostSplit({ divisions, title }: { divisions: ProjectDivision[]; title: string }) {
  const split = allSplit(divisions);
  const sum = split.material + split.labor + split.overhead;
  const rows = [
    { label: t('Materiais'), value: split.material, tint: '#d5dce3' },
    { label: t('Mão de obra'), value: split.labor, tint: '#d4dfd6' },
    { label: t('Indiretos'), value: split.overhead, tint: '#e3dfda' },
  ];

  return (
    <div className="bw-side__block bw-side__split">
      <div className="bw-side__heading">{title}</div>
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

const CONTRACTOR_TONES = ['#3f6286', '#7d4a78', '#86650f', '#257176', '#a04058', '#55524d'];

/** Cada empreiteiro mantém a cor em toda a página, sem repetir enquanto houver cores livres */
function contractorTones(proposals: ContractorProposal[]) {
  const tones = new Map<string, string>();
  for (const name of [...new Set(proposals.map(o => o.contractorName))].sort()) {
    let slot = [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 0) % CONTRACTOR_TONES.length;
    if (tones.size < CONTRACTOR_TONES.length) {
      while ([...tones.values()].includes(CONTRACTOR_TONES[slot])) slot = (slot + 1) % CONTRACTOR_TONES.length;
    }
    tones.set(name, CONTRACTOR_TONES[slot]);
  }
  return tones;
}

function ContractorMark({ name, tone }: { name: string; tone?: string }) {
  return <span className="bw-mark" style={{ background: tone }} aria-hidden="true">{initials(name)}</span>;
}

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
    <div className="bw-swatch" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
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
