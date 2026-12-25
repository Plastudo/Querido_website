import { useEffect, useMemo, useState } from 'react';
import type { Project, ProjectDivision, BudgetItem, Unit } from '../../types';
import type { PDFData } from '../../utils/exportPDF';
import type { ContractorBudgetWithItems } from '../../types/questionnaire';
import {
  createClientBudget,
  updateClientBudget,
  updateBudgetTarget,
  type DivisionToSave,
} from '../../services/clientBudgetService';
import {
  fetchDivisionsByPrefix,
  fetchContractorBudgets,
  createContractorBudget,
  updateContractorBudget,
  deleteContractorBudget,
  type ContractorItemInput,
} from '../../services/contractorBudgetService';
import { useProtectedAction } from '../../hooks/useProtectedAction';
import ContractorBudgetForm from './ContractorBudgetForm';
import BudgetWorkspace, { type ContractorProposal } from './BudgetWorkspace';
import type { DivisionAlinea } from './contractorBudgetTypes';

const REGION_MULTIPLIER = {
  Norte:     1.000,
  Centro:    1.075,
  LisboaSul: 1.175,
} as const;

const UNIT_LABEL: Record<Unit, string> = { m2: 'm²', ml: 'ml', un: 'un', hr: 'h', vb: 'vb' };

// ─── Props ────────────────────────────────────────────────────────────────────

interface Props {
  project: Project;
  savedBudgetId?: string;
  onBack?: (editedProject: Project, savedBudgetId?: string) => void;
  onAddDivision?: (editedProject: Project, savedBudgetId?: string) => void;
  onPreview?: (data: PDFData) => void;
  /** Chamado quando a obra passa a ter um novo registo gravado */
  onSaved?: (project: Project, savedBudgetId: string) => void;
}

// ─── Deep-copy helper ─────────────────────────────────────────────────────────

function cloneDivisions(divisions: ProjectDivision[]): ProjectDivision[] {
  return divisions.map(d => ({
    ...d,
    budget: {
      ...d.budget,
      sections: d.budget.sections.map(s => ({
        ...s,
        items: s.items.map(i => ({ ...i })),
      })),
    },
  }));
}

/** Localiza uma alínea (workType + itemId) nas divisões dadas. */
function findItem(divisions: ProjectDivision[], workType: string, itemId: string): BudgetItem | undefined {
  const division = divisions.find(d => d.workType === workType);
  if (!division) return undefined;
  for (const section of division.budget.sections) {
    const item = section.items.find(it => it.id === itemId);
    if (item) return item;
  }
  return undefined;
}

/** Localiza os índices (divisão/secção/item) de uma alínea, para usar com updateItem. */
function findItemLocation(divisions: ProjectDivision[], workType: string, itemId: string): { di: number; si: number; ii: number } | null {
  const di = divisions.findIndex(d => d.workType === workType);
  if (di === -1) return null;
  const sections = divisions[di].budget.sections;
  for (let si = 0; si < sections.length; si++) {
    const ii = sections[si].items.findIndex(it => it.id === itemId);
    if (ii !== -1) return { di, si, ii };
  }
  return null;
}

/** Decomposição material/mão de obra/indiretos de uma alínea — quando o item não
 *  traz o split explícito, cai no `category` (mesma convenção do BudgetWorkspace). */
function resolveSplit(item: BudgetItem): { material: number; labor: number; overhead: number } {
  const hasSplit = item.materialCost != null || item.laborCost != null || item.overheadCost != null;
  if (hasSplit) return { material: item.materialCost ?? 0, labor: item.laborCost ?? 0, overhead: item.overheadCost ?? 0 };
  return item.category === 'material'
    ? { material: item.unitPrice, labor: 0, overhead: 0 }
    : { material: 0, labor: item.unitPrice, overhead: 0 };
}

const dateFmt = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short' });

// ─── Component ────────────────────────────────────────────────────────────────

export default function ConsolidatedBudgetView({ project, savedBudgetId, onBack, onAddDivision, onPreview, onSaved }: Props) {
  const { region } = project;
  const multiplier = REGION_MULTIPLIER[region] ?? 1;
  const { withAuth } = useProtectedAction();

  const [divisions, setDivisions] = useState<ProjectDivision[]>(() => cloneDivisions(project.divisions));
  // Última versão conhecida como "guardada" (ou a carregada inicialmente, se ainda
  // por guardar) — usada para saber que alíneas têm edição pendente e para as
  // poder reverter/descartar.
  const [originalDivisions, setOriginalDivisions] = useState<ProjectDivision[]>(() => cloneDivisions(project.divisions));

  const [saveMode, setSaveMode] = useState<'idle' | 'choosing' | 'saved'>('idle');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [activeBudgetId, setActiveBudgetId] = useState<string | undefined>(savedBudgetId);
  const [targetBudget, setTargetBudget] = useState<number | undefined>(project.targetBudget ?? undefined);

  // ── Orçamentos de empreiteiros (comparação) ─────────────────────────────────

  const [divisionIdMap, setDivisionIdMap] = useState<Record<string, number>>({});
  const [contractorBudgets, setContractorBudgets] = useState<ContractorBudgetWithItems[]>([]);
  const [contractorForm, setContractorForm] = useState<{
    divisionId: number;
    divisionLabel: string;
    items: DivisionAlinea[];
    existing?: ContractorBudgetWithItems;
  } | null>(null);

  useEffect(() => {
    if (!activeBudgetId) { setDivisionIdMap({}); setContractorBudgets([]); return; }
    let cancelled = false;
    (async () => {
      try {
        const prefixes = divisions.map(d => d.workType);
        const [divRows, cbs] = await Promise.all([
          fetchDivisionsByPrefix(prefixes),
          fetchContractorBudgets(activeBudgetId),
        ]);
        if (cancelled) return;
        setDivisionIdMap(Object.fromEntries(divRows.map(d => [d.prefix, d.id])));
        setContractorBudgets(cbs);
      } catch {
        // secção suplementar — falha silenciosa não bloqueia o resto da página
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBudgetId, divisions.length]);

  // ── Mutação de itens ─────────────────────────────────────────────────────────

  const updateItem = (di: number, si: number, ii: number, patch: Partial<BudgetItem>) => {
    setDivisions(prev => prev.map((div, dIdx) => {
      if (dIdx !== di) return div;
      const newSections = div.budget.sections.map((section, sIdx) => {
        if (sIdx !== si) return section;
        return {
          ...section,
          items: section.items.map((item, iIdx) => {
            if (iIdx !== ii) return item;
            const next = { ...item, ...patch };
            next.totalPrice = next.quantity * next.unitPrice;
            return next;
          }),
        };
      });
      const newTotal = newSections.flatMap(s => s.items).reduce((sum, i) => sum + i.totalPrice, 0);
      return { ...div, budget: { ...div.budget, sections: newSections, totalPrice: newTotal } };
    }));
  };

  // ── Callbacks de edição vindos do BudgetWorkspace (workType + itemId) ────────

  const handleQuantityChange = (workType: string, itemId: string, quantity: number) => {
    const loc = findItemLocation(divisions, workType, itemId);
    if (!loc) return;
    updateItem(loc.di, loc.si, loc.ii, { quantity });
  };

  const handleMaterialChange = (workType: string, itemId: string, materialCostDisplay: number) => {
    const loc = findItemLocation(divisions, workType, itemId);
    if (!loc) return;
    const item = divisions[loc.di].budget.sections[loc.si].items[loc.ii];
    const split = resolveSplit(item);
    // O valor chega em preço "regional" (o que o utilizador vê); guarda-se em
    // preço base, tal como o resto do item.
    const materialCost = materialCostDisplay / multiplier;
    const unitPrice = materialCost + split.labor + split.overhead;
    // Fixa explicitamente mão de obra/indiretos herdados do `category` — sem isto,
    // a próxima leitura do split via materialCost definido perderia esses valores.
    updateItem(loc.di, loc.si, loc.ii, { materialCost, laborCost: split.labor, overheadCost: split.overhead, unitPrice });
  };

  const handleRevertItem = (workType: string, itemId: string) => {
    const loc = findItemLocation(divisions, workType, itemId);
    const original = findItem(originalDivisions, workType, itemId);
    if (!loc || !original) return;
    updateItem(loc.di, loc.si, loc.ii, {
      quantity: original.quantity,
      unitPrice: original.unitPrice,
      materialCost: original.materialCost,
      laborCost: original.laborCost,
      overheadCost: original.overheadCost,
    });
  };

  const editedItemIds = useMemo(() => {
    const ids: string[] = [];
    divisions.forEach(d => d.budget.sections.forEach(s => s.items.forEach(it => {
      const original = findItem(originalDivisions, d.workType, it.id);
      if (!original) return;
      const changed = original.quantity !== it.quantity
        || original.unitPrice !== it.unitPrice
        || (original.materialCost ?? null) !== (it.materialCost ?? null);
      if (changed) ids.push(it.id);
    })));
    return ids;
  }, [divisions, originalDivisions]);

  // ── Orçamento alvo do cliente (grava-se sozinho, independente da edição de itens) ──

  const persistTargetBudget = async (value: number | undefined) => {
    if (!activeBudgetId) return; // ainda por guardar — fica só em memória
    try {
      await updateBudgetTarget(activeBudgetId, value ?? null);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Erro ao guardar orçamento-alvo');
    }
  };

  const handleTargetBudgetChange = (value: number) => {
    const next = value > 0 ? value : undefined;
    if (next === targetBudget) return;
    setTargetBudget(next);
    void persistTargetBudget(next);
  };

  /** Alíneas (line items) of a division's system budget, region-adjusted, keyed
   *  by option_id — the same shape feeding both the input form and the comparison. */
  const buildAlineas = (division: ProjectDivision): DivisionAlinea[] =>
    division.budget.sections.flatMap(s => s.items.map(item => ({
      optionId: Number(item.id),
      sectionTitle: s.title,
      name: item.name,
      unit: UNIT_LABEL[item.unit] ?? item.unit,
      systemQuantity: item.quantity,
      systemUnitPrice: item.unitPrice * multiplier,
      systemTotal: item.totalPrice * multiplier,
    })));

  const handleSaveContractorBudget = async (name: string, items: ContractorItemInput[]) => {
    if (!activeBudgetId || !contractorForm) return;
    if (contractorForm.existing) {
      await updateContractorBudget(contractorForm.existing.id, name, items);
    } else {
      await createContractorBudget(activeBudgetId, contractorForm.divisionId, name, items);
    }
    setContractorBudgets(await fetchContractorBudgets(activeBudgetId));
    setContractorForm(null);
  };

  const handleAddProposal = (workType: string) => {
    const division = divisions.find(d => d.workType === workType);
    const divisionId = divisionIdMap[workType];
    if (!division || divisionId === undefined) return;
    withAuth(() => setContractorForm({ divisionId, divisionLabel: division.label, items: buildAlineas(division) }));
  };

  const handleEditProposal = (id: string) => {
    const cb = contractorBudgets.find(c => c.id === id);
    if (!cb) return;
    const division = divisions.find(d => divisionIdMap[d.workType] === cb.division_id);
    if (!division) return;
    setContractorForm({ divisionId: cb.division_id, divisionLabel: division.label, items: buildAlineas(division), existing: cb });
  };

  const handleDeleteProposal = async (id: string) => {
    const cb = contractorBudgets.find(c => c.id === id);
    if (!cb) return;
    if (!confirm(`Eliminar o orçamento de "${cb.contractor_name}"? Esta ação não pode ser desfeita.`)) return;
    await deleteContractorBudget(id);
    setContractorBudgets(prev => prev.filter(c => c.id !== id));
  };

  const divisionCount = divisions.length;
  const title = divisionCount === 1
    ? `Orçamento ${divisions[0].label}`
    : `Obra Completa · ${divisionCount} divisões`;

  // ── Propostas de empreiteiros, no formato do BudgetWorkspace ────────────────

  const workTypeByDivisionId = useMemo(() => {
    const map: Record<number, string> = {};
    Object.entries(divisionIdMap).forEach(([workType, id]) => { map[id] = workType; });
    return map;
  }, [divisionIdMap]);

  const proposals: ContractorProposal[] = contractorBudgets.map(cb => ({
    id: cb.id,
    workType: workTypeByDivisionId[cb.division_id] ?? '',
    contractorName: cb.contractor_name,
    total: cb.contractor_budget_items.reduce((sum, it) => sum + it.total_price, 0),
    meta: `recebido ${dateFmt.format(new Date(cb.created_at))}`,
  }));

  // ── Divisões ajustadas ao preço regional, para o BudgetWorkspace desenhar ───
  // (o estado `divisions` mantém-se sempre em preço base; só a apresentação e a
  // escrita de volta — ver handleMaterialChange — passam pelo multiplicador.)

  const displayDivisions = useMemo<ProjectDivision[]>(() => divisions.map(d => ({
    ...d,
    budget: {
      ...d.budget,
      sections: d.budget.sections.map(s => ({
        ...s,
        items: s.items.map(it => ({
          ...it,
          unitPrice: it.unitPrice * multiplier,
          materialCost: it.materialCost != null ? it.materialCost * multiplier : it.materialCost,
          laborCost: it.laborCost != null ? it.laborCost * multiplier : it.laborCost,
          overheadCost: it.overheadCost != null ? it.overheadCost * multiplier : it.overheadCost,
        })),
      })),
    },
  })), [divisions, multiplier]);

  // ── Callbacks ────────────────────────────────────────────────────────────────

  const editedProject: Project = { region, divisions, targetBudget };

  const handlePreview = () => {
    const sections = divisions.flatMap(d =>
      d.budget.sections.map(s => ({
        ...s,
        title: divisionCount > 1 ? `${d.label} · ${s.title}` : s.title,
        items: s.items.map(i => ({ ...i })),
      }))
    );
    const allItems = divisions.flatMap(d => d.budget.sections.flatMap(s => s.items));
    const grandTotal = allItems.reduce((sum, i) => sum + i.totalPrice * multiplier, 0);
    const materialTotal = allItems.reduce((sum, i) => sum + resolveSplit(i).material * i.quantity * multiplier, 0);
    const laborTotal = allItems.reduce((sum, i) => sum + resolveSplit(i).labor * i.quantity * multiplier, 0);
    const overheadTotal = allItems.reduce((sum, i) => sum + resolveSplit(i).overhead * i.quantity * multiplier, 0);
    onPreview?.({ sections, title, region, multiplier, materialTotal, laborTotal, overheadTotal, grandTotal });
  };

  const confirmSaved = () => {
    setOriginalDivisions(cloneDivisions(divisions));
    setSaveMode('saved');
    setTimeout(() => setSaveMode('idle'), 2500);
  };

  const buildDivisionsPayload = (): DivisionToSave[] =>
    divisions.map(d => ({ workType: d.workType, answers: d.answers ?? {} }));

  const handleSaveClick = async () => {
    setSaveError(null);
    if (activeBudgetId) {
      setSaveMode('choosing');
      return;
    }
    try {
      setIsSaving(true);
      const newId = await createClientBudget(title, region, buildDivisionsPayload(), targetBudget ?? null);
      setActiveBudgetId(newId);
      confirmSaved();
      onSaved?.(editedProject, newId);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Erro ao guardar');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdate = async () => {
    setSaveError(null);
    try {
      setIsSaving(true);
      await updateClientBudget(activeBudgetId!, buildDivisionsPayload(), targetBudget ?? null);
      confirmSaved();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Erro ao guardar');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAsNew = async () => {
    setSaveError(null);
    try {
      setIsSaving(true);
      const newId = await createClientBudget(title, region, buildDivisionsPayload(), targetBudget ?? null);
      setActiveBudgetId(newId);
      confirmSaved();
      onSaved?.(editedProject, newId);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Erro ao guardar');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDiscard = () => {
    setDivisions(cloneDivisions(originalDivisions));
  };

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <>
      <BudgetWorkspace
        projectTitle={title}
        divisions={displayDivisions}
        targetBudget={targetBudget ?? null}
        proposals={proposals}
        editedItemIds={editedItemIds}
        pendingCount={editedItemIds.length}
        isSaved={!!activeBudgetId}
        isSaving={isSaving}
        onQuantityChange={handleQuantityChange}
        onMaterialChange={handleMaterialChange}
        onRevertItem={handleRevertItem}
        onTargetBudgetChange={handleTargetBudgetChange}
        onSave={() => withAuth(handleSaveClick)}
        onDiscard={handleDiscard}
        onAddDivision={() => onAddDivision?.(editedProject, activeBudgetId)}
        onPreview={handlePreview}
        onBack={() => onBack?.(editedProject, activeBudgetId)}
        onAddProposal={handleAddProposal}
        onEditProposal={handleEditProposal}
        onDeleteProposal={handleDeleteProposal}
      />

      {/* Escolha "atualizar vs. guardar como novo" — só existe quando já há um
          orçamento guardado; fica flutuante porque o novo layout não reserva
          espaço fixo para ela (ver onSave acima). */}
      {saveMode === 'choosing' && (
        <div style={{
          position: 'fixed', top: 90, right: 40, zIndex: 60,
          background: 'var(--color-bg-card)', border: '1px solid var(--color-border-card)',
          borderRadius: 'var(--radius-card)', boxShadow: '0 8px 32px rgba(0,0,0,0.14)',
          overflow: 'hidden', minWidth: 240,
        }}>
          <div style={{ padding: '10px 14px 8px', fontSize: 11, fontWeight: 600, color: 'var(--color-text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.07em', borderBottom: '1px solid var(--color-border-subtle)' }}>
            Guardar alterações como…
          </div>
          <button
            onClick={handleUpdate}
            style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'var(--font-family)', borderBottom: '1px solid var(--color-border-subtle)' }}
          >
            <span style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--color-primary-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <svg width="14" height="14" fill="none" stroke="var(--color-primary)" viewBox="0 0 24 24" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                <polyline points="1 4 1 10 7 10" /><path d="M3.51 15a9 9 0 1 0 .49-3.65" />
              </svg>
            </span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--color-text-primary)' }}>Atualizar orçamento</div>
              <div style={{ fontSize: 12, color: 'var(--color-text-tertiary)', marginTop: 1 }}>Substitui o orçamento guardado</div>
            </div>
          </button>
          <button
            onClick={handleSaveAsNew}
            style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'var(--font-family)', borderBottom: '1px solid var(--color-border-subtle)' }}
          >
            <span style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(0,0,0,0.04)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <svg width="14" height="14" fill="none" stroke="var(--color-text-secondary)" viewBox="0 0 24 24" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                <polyline points="17 21 17 13 7 13 7 21" /><polyline points="7 3 7 8 15 8" />
              </svg>
            </span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--color-text-primary)' }}>Guardar como novo</div>
              <div style={{ fontSize: 12, color: 'var(--color-text-tertiary)', marginTop: 1 }}>Cria uma cópia independente</div>
            </div>
          </button>
          <button
            onClick={() => setSaveMode('idle')}
            style={{ width: '100%', padding: '9px 16px', background: 'none', border: 'none', cursor: 'pointer', fontSize: 13, color: 'var(--color-text-tertiary)', fontFamily: 'var(--font-family)' }}
          >
            Cancelar
          </button>
        </div>
      )}

      {saveError && (
        <div style={{
          position: 'fixed', bottom: 20, right: 40, zIndex: 60,
          background: '#fee2e2', color: '#dc2626', padding: '10px 16px',
          borderRadius: 8, fontSize: 13, boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
        }}>
          {saveError}
        </div>
      )}

      {isSaving && (
        <div style={{
          position: 'fixed', bottom: 20, right: 40, zIndex: 60,
          background: 'var(--ink)', color: '#fff', padding: '10px 16px',
          borderRadius: 8, fontSize: 13, boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
        }}>
          A guardar…
        </div>
      )}

      {contractorForm && (
        <ContractorBudgetForm
          divisionLabel={contractorForm.divisionLabel}
          items={contractorForm.items}
          existing={contractorForm.existing}
          onSave={handleSaveContractorBudget}
          onClose={() => setContractorForm(null)}
        />
      )}
    </>
  );
}
