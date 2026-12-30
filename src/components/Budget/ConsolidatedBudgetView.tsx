import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { customProjectName, projectName, storedProjectName } from '../../utils/projectName';
import { divisionNames, itemKey, MAX_DIVISION_NAME, withNewIds } from '../../utils/divisions';
import type { Project, ProjectDivision, BudgetItem, ItemOverride } from '../../types';
import { unitLabel } from '../../utils/units';
import type { PDFData } from '../../utils/budgetDocument';
import type { ContractorBudgetWithItems } from '../../types/questionnaire';
import {
  createClientBudget,
  updateClientBudget,
  updateBudgetName, updateBudgetTarget,
  toDivisionsToSave,
} from '../../services/clientBudgetService';
import {
  fetchContractorBudgets,
  createContractorBudget,
  updateContractorBudget,
  deleteContractorBudget,
  setContractorBudgetVat,
  type ContractorBudgetInput,
} from '../../services/contractorBudgetService';
import { applyItemOverride, resolveSplit } from '../../utils/budgetOverrides';
import { useProtectedAction } from '../../hooks/useProtectedAction';
import { fetchQuoteRequests } from '../../services/quoteRequestService';
import { deleteQuoteResponses, fetchQuoteResponses, setQuoteResponseVat } from '../../services/quoteResponseService';
import { downloadAttachment } from '../../services/attachmentService';
import type { QuoteRequest, QuoteResponse } from '../../types/quoteRequest';
import { readFilledRequest, type FilledRequest } from '../../utils/filledRequest';
import { changeAndShow } from '../../utils/scroll';
import { buildProposals, type ContractorProposal } from '../../utils/proposals';
import FilledRequestDialog from '../QuoteRequest/FilledRequestDialog';
import QuoteRequestDialog from '../QuoteRequest/QuoteRequestDialog';
import QuoteResponseDialog from '../QuoteRequest/QuoteResponseDialog';
import ContractorBudgetForm from './ContractorBudgetForm';
import ProposalActions from './ProposalActions';
import VatDialog from './VatDialog';
import BudgetPreview from './BudgetPreview';
import BudgetWorkspace, { type BudgetTab } from './BudgetWorkspace';
import { useDivisions } from '../../hooks/useDivisions';
import { useNotifications } from '../../hooks/useNotifications';
import type { DivisionAlinea, ProposalDivision } from './contractorBudgetTypes';
import { isEnglish, t, tc } from '../../i18n';

const REGION_MULTIPLIER = {
  Norte:     1.000,
  Centro:    1.075,
  LisboaSul: 1.175,
} as const;


// ─── Props ────────────────────────────────────────────────────────────────────

interface Props {
  project: Project;
  savedBudgetId?: string;
  /** Divisão que não se conseguiu gravar ao terminar o questionário */
  unsavedDivisionId?: string;
  /** Pré-visualização do admin: mostra tudo, não grava nada */
  preview?: boolean;
  onBack?: (editedProject: Project, savedBudgetId?: string) => void;
  onAddDivision?: (editedProject: Project, savedBudgetId?: string) => void;
  /** Chamado sempre que o estado gravado da obra muda */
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

/** Localiza uma alínea nas divisões dadas. */
function findItem(divisions: ProjectDivision[], divisionId: string, itemId: string): BudgetItem | undefined {
  const division = divisions.find(d => d.id === divisionId);
  if (!division) return undefined;
  for (const section of division.budget.sections) {
    const item = section.items.find(it => it.id === itemId);
    if (item) return item;
  }
  return undefined;
}

/** Localiza os índices (divisão/secção/item) de uma alínea, para usar com updateItem. */
function findItemLocation(divisions: ProjectDivision[], divisionId: string, itemId: string): { di: number; si: number; ii: number } | null {
  const di = divisions.findIndex(d => d.id === divisionId);
  if (di === -1) return null;
  const sections = divisions[di].budget.sections;
  for (let si = 0; si < sections.length; si++) {
    const ii = sections[si].items.findIndex(it => it.id === itemId);
    if (ii !== -1) return { di, si, ii };
  }
  return null;
}

const PREVIEW_MESSAGE = 'Isto é uma pré-visualização: nada é guardado.';

// ─── Component ────────────────────────────────────────────────────────────────

export default function ConsolidatedBudgetView({ project, savedBudgetId, unsavedDivisionId, preview = false, onBack, onAddDivision, onSaved }: Props) {
  const { region } = project;
  const multiplier = REGION_MULTIPLIER[region] ?? 1;
  const { withAuth } = useProtectedAction();
  const location = useLocation();
  const navigate = useNavigate();
  // A pré-visualização do PDF tem endereço próprio, para o botão de retroceder a
  // fechar, mas abre por cima da obra: sair desta página perderia as edições.
  const showPdf = new URLSearchParams(location.search).has('pdf');

  const { divisions: divisionTypes, isLoading: isLoadingTypes } = useDivisions(preview ? 'draft' : 'live');
  const divisionIcon = (division: ProjectDivision) =>
    isLoadingTypes ? undefined : divisionTypes.find(d => d.prefix === division.workType)?.icon_type ?? 'outros';

  const [divisions, setDivisions] = useState<ProjectDivision[]>(() => cloneDivisions(project.divisions));
  // Última versão conhecida como "guardada" (ou a carregada inicialmente, se ainda
  // por guardar) — usada para saber que alíneas têm edição pendente e para as
  // poder reverter/descartar.
  const [originalDivisions, setOriginalDivisions] = useState<ProjectDivision[]>(() =>
    cloneDivisions(project.divisions.filter(d => d.id !== unsavedDivisionId)));

  const [saveMode, setSaveMode] = useState<'idle' | 'choosing' | 'saved'>('idle');
  const [isSaving, setIsSaving] = useState(false);
  const { view, viewId } = (location.state ?? {}) as { view?: 'proposals' | 'requests'; viewId?: number };
  const [openedView, setOpenedView] = useState(viewId);
  const [tab, setTab] = useState<BudgetTab>(view === 'proposals' ? 'orcamentos' : 'simulacoes');
  const [showRequests, setShowRequests] = useState(view === 'requests');
  if (viewId !== openedView) {
    setOpenedView(viewId);
    if (view === 'proposals') { setTab('orcamentos'); setShowRequests(false); }
    if (view === 'requests') setShowRequests(true);
  }
  const [saveError, setSaveError] = useState<string | null>(
    unsavedDivisionId ? t('A divisão nova ainda não está guardada. Clique em "Guardar alterações" para tentar novamente.') : null,
  );
  const [activeBudgetId, setActiveBudgetId] = useState<string | undefined>(savedBudgetId);
  const [targetBudget, setTargetBudget] = useState<number | undefined>(project.targetBudget ?? undefined);
  const [name, setName] = useState<string | undefined>(project.name);
  const title = projectName({ name, divisions });

  // ── Orçamentos de empreiteiros (comparação) ─────────────────────────────────

  const [contractorBudgets, setContractorBudgets] = useState<ContractorBudgetWithItems[]>([]);
  const [contractorForm, setContractorForm] = useState<{
    divisions: ProposalDivision[];
    existing?: ContractorBudgetWithItems;
  } | null>(null);
  const [responses, setResponses] = useState<QuoteResponse[]>([]);
  const [requests, setRequests] = useState<QuoteRequest[]>([]);
  const [vatProposalId, setVatProposalId] = useState<string | null>(null);
  const [shownProposalId, setShownProposalId] = useState<string | null>(null);
  const [filledPdf, setFilledPdf] = useState<{ file: File; filled: FilledRequest<QuoteRequest> } | null>(null);

  const loadResponses = useCallback((budgetId: string) =>
    Promise.all([fetchQuoteResponses(budgetId), fetchQuoteRequests(budgetId)]).then(([received, sent]) => {
      setResponses(received);
      setRequests(sent);
    }), []);

  useEffect(() => {
    if (activeBudgetId) loadResponses(activeBudgetId).catch(() => {});
  }, [activeBudgetId, loadResponses]);

  // Uma proposta que chega com a obra aberta aparece logo; vê-la no separador conta como lida
  const { notifications, markRead } = useNotifications();
  const newResponses = notifications.filter(n => n.kind === 'response' && !n.is_read && n.budget_id === activeBudgetId).map(n => n.key).join(' ');
  useEffect(() => {
    if (!activeBudgetId || !newResponses) return;
    loadResponses(activeBudgetId).then(() => { if (tab === 'orcamentos') markRead(newResponses.split(' ')); }, () => {});
  }, [activeBudgetId, newResponses, tab, loadResponses, markRead]);

  useEffect(() => {
    if (!activeBudgetId) return;
    let cancelled = false;
    (async () => {
      try {
        const cbs = await fetchContractorBudgets(activeBudgetId);
        if (!cancelled) setContractorBudgets(cbs);
      } catch {
        // secção suplementar — falha silenciosa não bloqueia o resto da página
      }
    })();
    return () => { cancelled = true; };
  }, [activeBudgetId]);

  // ── Mutação de itens ─────────────────────────────────────────────────────────

  const updateItem = (
    di: number, si: number, ii: number,
    update: (item: BudgetItem) => BudgetItem,
    nextOverride: (current: ItemOverride | undefined) => ItemOverride | undefined,
  ) => {
    setDivisions(prev => prev.map((div, dIdx) => {
      if (dIdx !== di) return div;
      const newSections = div.budget.sections.map((section, sIdx) => {
        if (sIdx !== si) return section;
        return {
          ...section,
          items: section.items.map((item, iIdx) => {
            if (iIdx !== ii) return item;
            return update(item);
          }),
        };
      });
      const newTotal = newSections.flatMap(s => s.items).reduce((sum, i) => sum + i.totalPrice, 0);
      const itemId = div.budget.sections[si].items[ii].id;
      const overrides = { ...div.overrides };
      const override = nextOverride(overrides[itemId]);
      if (override) overrides[itemId] = override;
      else delete overrides[itemId];
      return { ...div, overrides, budget: { ...div.budget, sections: newSections, totalPrice: newTotal } };
    }));
  };

  const editItem = (divisionId: string, itemId: string, edit: ItemOverride) => {
    const loc = findItemLocation(divisions, divisionId, itemId);
    if (!loc) return;
    updateItem(loc.di, loc.si, loc.ii, item => applyItemOverride(item, edit), current => ({ ...current, ...edit }));
  };

  // ── Callbacks de edição vindos do BudgetWorkspace (id da divisão + itemId) ────────

  const handleQuantityChange = (divisionId: string, itemId: string, quantity: number) => {
    editItem(divisionId, itemId, { quantity });
  };

  const handleMaterialChange = (divisionId: string, itemId: string, materialCostDisplay: number) => {
    // O valor chega em preço "regional" (o que o utilizador vê); guarda-se em preço base.
    editItem(divisionId, itemId, { materialCost: materialCostDisplay / multiplier });
  };

  const handleRevertItem = (divisionId: string, itemId: string) => {
    const loc = findItemLocation(divisions, divisionId, itemId);
    const original = findItem(originalDivisions, divisionId, itemId);
    if (!loc || !original) return;
    const originalOverride = originalDivisions.find(d => d.id === divisionId)?.overrides?.[itemId];
    updateItem(loc.di, loc.si, loc.ii, () => ({ ...original }), () => originalOverride);
  };

  const editedItemIds = useMemo(() => {
    const ids: string[] = [];
    divisions.forEach(d => d.budget.sections.forEach(s => s.items.forEach(it => {
      const original = findItem(originalDivisions, d.id, it.id);
      if (!original) return;
      const changed = original.quantity !== it.quantity
        || original.unitPrice !== it.unitPrice
        || (original.materialCost ?? null) !== (it.materialCost ?? null);
      if (changed) ids.push(itemKey(d.id, it.id));
    })));
    return ids;
  }, [divisions, originalDivisions]);

  const names = divisionNames(divisions);

  const handleDivisionNameChange = (divisionId: string, value: string) => {
    const typed = value.trim().slice(0, MAX_DIVISION_NAME).trim();
    const automatic = divisionNames(divisions.map(d => (d.id === divisionId ? { ...d, name: undefined } : d)));
    setDivisions(prev => prev.map((d, i) => (
      d.id === divisionId ? { ...d, name: typed && typed !== automatic[i] ? typed : undefined } : d
    )));
  };

  const changedDivisions = divisions.filter(d => {
    const original = originalDivisions.find(o => o.id === d.id);
    return !original || original.name !== d.name;
  }).length;
  const pendingCount = editedItemIds.length + (activeBudgetId ? changedDivisions : 0);

  const savedTotal = useMemo(() => originalDivisions
    .flatMap(d => d.budget.sections.flatMap(s => s.items))
    .reduce((sum, it) => sum + it.unitPrice * it.quantity, 0) * multiplier, [originalDivisions, multiplier]);

  // ── Orçamento alvo do cliente (grava-se sozinho, independente da edição de itens) ──

  const persistTargetBudget = async (value: number | undefined) => {
    if (!activeBudgetId) return; // ainda por guardar — fica só em memória
    try {
      await updateBudgetTarget(activeBudgetId, value ?? null);
      onSaved?.({ name, region, divisions: originalDivisions, targetBudget: value }, activeBudgetId);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : t('Erro ao guardar orçamento-alvo'));
    }
  };

  // O nome também se grava sozinho; vazio repõe o automático.
  const handleNameChange = async (value: string) => {
    const typed = value.trim();
    const next = typed ? customProjectName(typed, divisions) : undefined;
    if (next === name) return;
    setName(next);
    if (!activeBudgetId) return;
    try {
      await updateBudgetName(activeBudgetId, storedProjectName({ name: next, divisions }));
      onSaved?.({ name: next, region, divisions: originalDivisions, targetBudget }, activeBudgetId);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : t('Erro ao guardar o nome'));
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
      sectionTitle: tc(s.title),
      name: tc(item.name),
      unit: unitLabel(item.unit),
      systemQuantity: item.quantity,
      systemUnitPrice: item.unitPrice * multiplier,
      systemTotal: item.totalPrice * multiplier,
    })));

  const handleSaveContractorBudget = async (divisionId: string | null, input: ContractorBudgetInput) => {
    if (!activeBudgetId || !contractorForm) return;
    const { existing } = contractorForm;
    if (existing) await updateContractorBudget(existing, input);
    const id = existing?.id ?? await createContractorBudget(activeBudgetId, divisionId, input);
    setContractorBudgets(await fetchContractorBudgets(activeBudgetId));
    changeAndShow(() => setContractorForm(null), `[data-offer="${id}"]`);
  };

  const showNotice = (message: string) => {
    setSaveError(message);
    setTimeout(() => setSaveError(current => (current === message ? null : current)), 5000);
  };

  const toProposalDivision = (division: ProjectDivision): ProposalDivision => ({
    id: division.id, label: names[divisions.indexOf(division)], icon: divisionIcon(division), items: buildAlineas(division),
  });

  const handleAddProposal = () => {
    if (preview) { setSaveError(t(PREVIEW_MESSAGE)); return; }
    if (!activeBudgetId) { showNotice(t('Guarde o orçamento antes de adicionar propostas.')); return; }
    const options = divisions.filter(d => originalDivisions.some(o => o.id === d.id));
    if (options.length === 0) { showNotice(t('Guarde o orçamento antes de adicionar propostas.')); return; }
    withAuth(() => setContractorForm({ divisions: options.map(toProposalDivision) }));
  };

  /** Se for um pedido preenchido, abre-o para confirmar; se não, devolve o motivo. */
  const handleReadPdf = async (file: File): Promise<string | null> => {
    const result = await readFilledRequest(await file.arrayBuffer(), requests);
    if (result.status === 'filled') {
      setContractorForm(null);
      setFilledPdf({ file, filled: result });
      return null;
    }
    return {
      none: t('Este PDF não tem os campos do pedido: pode ter sido digitalizado, impresso ou ser um documento do empreiteiro. Ficou anexado; introduza os valores abaixo.'),
      empty: t('Os campos deste PDF estão vazios. Se foi preenchido à mão, introduza os valores abaixo. O ficheiro ficou anexado.'),
      other: t('Este PDF é de um pedido de outra obra. Confirme o ficheiro ou introduza os valores abaixo.'),
    }[result.status];
  };

  const handleEditProposal = (id: string) => {
    const cb = contractorBudgets.find(c => c.id === id);
    if (!cb) return;
    const covered = cb.client_budget_division_id ? divisions.filter(d => d.id === cb.client_budget_division_id) : divisions;
    if (covered.length === 0) return;
    setContractorForm({ divisions: covered.map(toProposalDivision), existing: cb });
  };

  const handleDeleteProposal = async (id: string): Promise<boolean> => {
    const received = proposals.find(p => p.id === id)?.responses;
    const cb = contractorBudgets.find(c => c.id === id);
    try {
      if (received) {
        if (!confirm(t('Eliminar a proposta de "{{name}}", com todas as divisões e versões? Esta ação não pode ser desfeita.', { name: received[0].content.name }))) return false;
        await deleteQuoteResponses(received);
        setResponses(prev => prev.filter(r => !received.includes(r)));
      } else if (cb) {
        if (!confirm(t('Eliminar a proposta de "{{name}}"? Esta ação não pode ser desfeita.', { name: cb.contractor_name }))) return false;
        await deleteContractorBudget(cb);
        setContractorBudgets(prev => prev.filter(c => c.id !== id));
      }
      return true;
    } catch {
      showNotice(t('Não foi possível eliminar a proposta. Tente novamente.'));
      return false;
    }
  };

  const handleDownloadAttachment = (id: string) => {
    const attachment = proposals.find(p => p.id === id)?.attachment;
    if (attachment) downloadAttachment(attachment).catch(() => showNotice(t('Não foi possível descarregar o ficheiro. Tente novamente.')));
  };

  const divisionCount = divisions.length;

  // ── Divisões ajustadas ao preço regional, para o BudgetWorkspace desenhar ───
  // (o estado `divisions` mantém-se sempre em preço base; só a apresentação e a
  // escrita de volta — ver handleMaterialChange — passam pelo multiplicador.)

  const english = isEnglish();
  const displayDivisions = useMemo<ProjectDivision[]>(() => divisions.map((d, di) => ({
    ...d,
    label: divisionNames(divisions)[di],
    budget: {
      ...d.budget,
      sections: d.budget.sections.map(s => ({
        ...s,
        title: tc(s.title),
        items: s.items.map(it => ({
          ...it,
          name: tc(it.name),
          unitPrice: it.unitPrice * multiplier,
          materialCost: it.materialCost != null ? it.materialCost * multiplier : it.materialCost,
          laborCost: it.laborCost != null ? it.laborCost * multiplier : it.laborCost,
          overheadCost: it.overheadCost != null ? it.overheadCost * multiplier : it.overheadCost,
        })),
      })),
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  })), [divisions, multiplier, english]);

  const proposals = buildProposals(displayDivisions, contractorBudgets, responses, requests[0]?.version ?? 0);
  const vatProposal = proposals.find(p => p.id === vatProposalId);
  const shownProposal = proposals.find(p => p.id === shownProposalId);
  const editedProposal = proposals.find(p => p.id === contractorForm?.existing?.id);
  const proposalActions = (proposal: ContractorProposal, close: () => void) => (
    <ProposalActions
      onSetVat={proposal.vatMissing && proposal.responses && !proposal.responses[0].link_id ? () => { close(); setVatProposalId(proposal.id); } : undefined}
      onDownload={proposal.attachment && !proposal.responses ? () => handleDownloadAttachment(proposal.id) : undefined}
      onDelete={async () => { if (await handleDeleteProposal(proposal.id)) close(); }}
    />
  );

  const handleSaveVat = async (vatIncluded: boolean | null, vatRate: number | null) => {
    if (!vatProposal || !activeBudgetId) return;
    if (vatProposal.responses) {
      await setQuoteResponseVat(vatProposal.responses[0].id, vatIncluded, vatRate);
      setResponses(await fetchQuoteResponses(activeBudgetId));
    } else {
      await setContractorBudgetVat(vatProposal.id, vatIncluded, vatRate);
      setContractorBudgets(await fetchContractorBudgets(activeBudgetId));
    }
    changeAndShow(() => setVatProposalId(null), `[data-offer="${vatProposal.id}"]`);
  };

  // ── Callbacks ────────────────────────────────────────────────────────────────

  const editedProject: Project = { name, region, divisions, targetBudget };

  const buildPdfData = (): PDFData => {
    const sections = divisions.flatMap((d, di) =>
      d.budget.sections.map(s => ({
        ...s,
        title: divisionCount > 1 ? `${names[di]} · ${tc(s.title)}` : tc(s.title),
        items: s.items.map(i => ({ ...i, name: tc(i.name) })),
      }))
    );
    const allItems = divisions.flatMap(d => d.budget.sections.flatMap(s => s.items));
    const grandTotal = allItems.reduce((sum, i) => sum + i.totalPrice * multiplier, 0);
    const materialTotal = allItems.reduce((sum, i) => sum + resolveSplit(i).material * i.quantity * multiplier, 0);
    const laborTotal = allItems.reduce((sum, i) => sum + resolveSplit(i).labor * i.quantity * multiplier, 0);
    const overheadTotal = allItems.reduce((sum, i) => sum + resolveSplit(i).overhead * i.quantity * multiplier, 0);
    return { sections, title, region, multiplier, materialTotal, laborTotal, overheadTotal, grandTotal };
  };

  const confirmSaved = (saved = divisions) => {
    setDivisions(saved);
    setOriginalDivisions(cloneDivisions(saved));
    setSaveMode('saved');
    setTimeout(() => setSaveMode('idle'), 2500);
  };

  const createSaved = async (): Promise<boolean> => {
    setSaveError(null);
    try {
      setIsSaving(true);
      const newId = await createClientBudget(storedProjectName({ name, divisions }), region, toDivisionsToSave(divisions), targetBudget ?? null);
      setActiveBudgetId(newId);
      confirmSaved();
      onSaved?.(editedProject, newId);
      return true;
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : t('Erro ao guardar'));
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveClick = async () => {
    if (preview) { setSaveError(t(PREVIEW_MESSAGE)); return; }
    if (activeBudgetId) {
      setSaveError(null);
      setSaveMode('choosing');
      return;
    }
    await createSaved();
  };

  const handleRequestQuotes = () => {
    if (preview) { setSaveError(t(PREVIEW_MESSAGE)); return; }
    withAuth(() => setShowRequests(true));
  };

  const handleUpdate = async (): Promise<boolean> => {
    setSaveError(null);
    try {
      setIsSaving(true);
      await updateClientBudget(activeBudgetId!, storedProjectName({ name, divisions }), toDivisionsToSave(divisions), targetBudget ?? null);
      confirmSaved();
      onSaved?.(editedProject, activeBudgetId!);
      return true;
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : t('Erro ao guardar'));
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAsNew = async () => {
    setSaveError(null);
    try {
      setIsSaving(true);
      const copy = withNewIds(divisions);
      const newId = await createClientBudget(storedProjectName({ name, divisions }), region, toDivisionsToSave(copy), targetBudget ?? null);
      setActiveBudgetId(newId);
      confirmSaved(copy);
      onSaved?.({ ...editedProject, divisions: copy }, newId);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : t('Erro ao guardar'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDiscard = () => {
    setDivisions(cloneDivisions(originalDivisions));
    setSaveError(null);
  };

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <>
      <div inert={showPdf} style={{ display: 'contents' }}>
        <BudgetWorkspace
          projectTitle={title}
          onProjectTitleChange={handleNameChange}
          divisions={displayDivisions}
          divisionIcon={divisionIcon}
          targetBudget={targetBudget ?? null}
          proposals={proposals}
          editedItemIds={editedItemIds}
          pendingCount={pendingCount}
          isSaved={!!activeBudgetId}
          savedTotal={savedTotal}
          isSaving={isSaving}
          onDivisionNameChange={handleDivisionNameChange}
          onQuantityChange={handleQuantityChange}
          onMaterialChange={handleMaterialChange}
          onRevertItem={handleRevertItem}
          onTargetBudgetChange={handleTargetBudgetChange}
          onSave={() => withAuth(handleSaveClick)}
          onDiscard={handleDiscard}
          onAddDivision={() => onAddDivision?.(editedProject, activeBudgetId)}
          tab={tab}
          onTabChange={setTab}
          onDownloadPdf={() => navigate({ search: '?pdf' }, { state: location.state })}
          onRequestQuotes={handleRequestQuotes}
          onBack={() => onBack?.(editedProject, activeBudgetId)}
          onAddProposal={handleAddProposal}
          onEditProposal={handleEditProposal}
          onDeleteProposal={handleDeleteProposal}
          onSetVat={setVatProposalId}
          onShowProposal={setShownProposalId}
          onDownloadAttachment={handleDownloadAttachment}
        />
      </div>

      {showPdf && <BudgetPreview data={buildPdfData()} onClose={() => navigate(-1)} />}

      {/* Escolha "atualizar vs. guardar como novo" — só existe quando já há um
          orçamento guardado; abre por cima do botão de guardar. */}
      {saveMode === 'choosing' && (
        <div className="bw-popup" style={{
          background: 'var(--color-bg-card)', border: '1px solid var(--color-border-card)',
          borderRadius: 'var(--radius-card)', boxShadow: '0 8px 32px rgba(0,0,0,0.14)',
          overflow: 'hidden', minWidth: 240,
        }}>
          <div style={{ padding: '10px 14px 8px', fontSize: 11, fontWeight: 600, color: 'var(--color-text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.07em', borderBottom: '1px solid var(--color-border-subtle)' }}>
            {t('Guardar alterações como…')}
          </div>
          <button
            onClick={handleUpdate}
            style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'var(--font-family)', borderBottom: '1px solid var(--color-border-subtle)' }}
          >
            <span style={{ width: 32, height: 32, borderRadius: 'var(--radius-sm)', background: 'var(--color-primary-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <svg width="14" height="14" fill="none" stroke="var(--color-primary)" viewBox="0 0 24 24" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                <polyline points="1 4 1 10 7 10" /><path d="M3.51 15a9 9 0 1 0 .49-3.65" />
              </svg>
            </span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--color-text-primary)' }}>{t('Atualizar orçamento')}</div>
              <div style={{ fontSize: 12, color: 'var(--color-text-tertiary)', marginTop: 1 }}>{t('Substitui o orçamento guardado')}</div>
            </div>
          </button>
          <button
            onClick={handleSaveAsNew}
            style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'var(--font-family)', borderBottom: '1px solid var(--color-border-subtle)' }}
          >
            <span style={{ width: 32, height: 32, borderRadius: 'var(--radius-sm)', background: 'rgba(0,0,0,0.04)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <svg width="14" height="14" fill="none" stroke="var(--color-text-secondary)" viewBox="0 0 24 24" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                <polyline points="17 21 17 13 7 13 7 21" /><polyline points="7 3 7 8 15 8" />
              </svg>
            </span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--color-text-primary)' }}>{t('Guardar como novo')}</div>
              <div style={{ fontSize: 12, color: 'var(--color-text-tertiary)', marginTop: 1 }}>{t('Criar uma cópia independente')}</div>
            </div>
          </button>
          <button
            onClick={() => setSaveMode('idle')}
            style={{ width: '100%', padding: '9px 16px', background: 'none', border: 'none', cursor: 'pointer', fontSize: 13, color: 'var(--color-text-tertiary)', fontFamily: 'var(--font-family)' }}
          >
            {t('Cancelar')}
          </button>
        </div>
      )}

      {saveError && (
        <div className="bw-popup" role="status" style={{
          background: 'var(--danger-soft)', color: 'var(--danger)', padding: '10px 16px',
          borderRadius: 'var(--radius)', fontSize: 13, boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
        }}>
          {saveError}
        </div>
      )}

      {isSaving && (
        <div className="bw-popup" role="status" style={{
          background: 'var(--ink)', color: '#fff', padding: '10px 16px',
          borderRadius: 'var(--radius)', fontSize: 13, boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
        }}>
          {t('A guardar…')}
        </div>
      )}

      {showRequests && (
        <QuoteRequestDialog
          budgetId={activeBudgetId}
          title={name ?? (divisionCount === 1 ? tc(divisions[0].label) : t('Obra completa'))}
          divisions={divisions}
          hasPendingChanges={pendingCount > 0}
          onSave={activeBudgetId ? handleUpdate : createSaved}
          onClose={() => {
            setShowRequests(false);
            if (activeBudgetId) loadResponses(activeBudgetId).catch(() => {});
          }}
        />
      )}

      {contractorForm && (
        <ContractorBudgetForm
          divisions={contractorForm.divisions}
          existing={contractorForm.existing}
          actions={editedProposal && proposalActions(editedProposal, () => setContractorForm(null))}
          onReadPdf={!contractorForm.existing && requests.length > 0 ? handleReadPdf : undefined}
          onSave={handleSaveContractorBudget}
          onClose={() => setContractorForm(null)}
        />
      )}

      {filledPdf && (
        <FilledRequestDialog
          {...filledPdf}
          onSaved={async () => {
            await loadResponses(activeBudgetId!);
            setFilledPdf(null);
          }}
          onClose={() => setFilledPdf(null)}
        />
      )}

      {vatProposal && (
        <VatDialog
          proposal={vatProposal}
          isExcluded={(vatProposal.responses?.[0].content.vatIncluded ?? contractorBudgets.find(c => c.id === vatProposal.id)?.vat_included) === false}
          onSave={handleSaveVat}
          onClose={() => setVatProposalId(null)}
        />
      )}
      {shownProposal?.responses && (
        <QuoteResponseDialog
          responses={shownProposal.responses}
          actions={proposalActions(shownProposal, () => setShownProposalId(null))}
          onClose={() => setShownProposalId(null)}
        />
      )}
    </>
  );
}
