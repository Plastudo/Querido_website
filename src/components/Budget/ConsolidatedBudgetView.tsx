import { useEffect, useRef, useState } from 'react';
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
import BudgetComparisonView from './BudgetComparisonView';
import ContractorBudgetForm from './ContractorBudgetForm';
import Money from './Money';
import type { DivisionAlinea } from './contractorBudgetTypes';

const REGION_MULTIPLIER = {
  Norte:     1.000,
  Centro:    1.075,
  LisboaSul: 1.175,
} as const;

const UNIT_LABEL: Record<Unit, string> = { m2: 'm²', ml: 'ml', un: 'un', hr: 'h', vb: 'vb' };

// Largura "de desenho" do conteúdo do card (título + legenda em linha + gráfico
// 250×190, centrados) — dimensionada ao mínimo que ainda cabe a legenda (o
// elemento mais largo) mesmo com valores grandes, para o card ficar o mais
// estreito possível. O conteúdo é sempre desenhado a esta largura e depois
// escalado uniformemente (CSS puro — container query de largura + min(), sem
// JS/ResizeObserver) apenas em função da LARGURA disponível — a altura é automática.
const CARD_DESIGN_WIDTH = 380;
const CARD_SCALE_CSS = `min(1, calc(100cqi / ${CARD_DESIGN_WIDTH}px))`;
// Altura do rodapé fixo (ver estilo do rodapé mais abaixo) — subtraída à altura do
// ecrã para o card nunca ficar tapado por ele.
const FOOTER_HEIGHT = 64;
// Altura da navbar global do site (.navbar em components.css — position: sticky,
// top: 0, height: 70px) — o cabeçalho fixo desta página tem de começar por baixo
// dela, não por cima.
const NAVBAR_HEIGHT = 70;
// Altura do cabeçalho fixo (ver estilo do cabeçalho mais abaixo) — usada para
// afastar o conteúdo por baixo dele e para o card do gráfico saber onde parar
// de colar (position: sticky) sem ficar tapado.
const HEADER_HEIGHT = 70;
// Margem fixa entre o card e o cabeçalho/rodapé — a mesma dos dois lados.
const CARD_MARGIN = 20;

// Gráfico em pétalas — réplica fiel do design "Gráfico donut adaptado": uma tela
// nativa de 430×430 (mesma técnica do ficheiro de referência) escalada para caber
// exatamente na caixa de 250×190, sem alterar as dimensões do cartão em redor.
const PETAL_CHART_WIDTH = 250;
const PETAL_CHART_HEIGHT = 190;
const PETAL_CANVAS = 430;
const PETAL_CANVAS_SCALE = 0.617;
const PETAL_CANVAS_OFFSET_X = -8;
const PETAL_CANVAS_OFFSET_Y = -12;
const PETAL_CENTER_SIZE = 156;
const PETAL_WIDTH = 126;
const PETAL_RIN = 60;

// Pontos (pct → h) tal como definidos no ficheiro de referência (7%→112, 24%→138,
// 69%→170) — não existe fórmula no ficheiro, são valores fixos do exemplo estático.
// Interpolamos linearmente entre eles (e extrapolamos com o mesmo declive nas pontas)
// para que, com as mesmas percentagens do exemplo, o resultado seja pixel-a-pixel
// igual ao ficheiro, e para percentagens diferentes a proporção se mantenha coerente.
const PETAL_H_POINTS: [number, number][] = [[7, 112], [24, 138], [69, 170]];
const petalHeightPx = (pct: number) => {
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
};

// ─── Inline editable cell ─────────────────────────────────────────────────────

interface CellInputProps {
  value: number;
  onChange: (v: string) => void;
  min?: number;
  step?: number;
}

function CellInput({ value, onChange, min = 0, step = 0.01 }: CellInputProps) {
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 5,
        background: focused ? 'rgba(217,119,66,0.07)' : hovered ? 'var(--sand)' : 'transparent',
        border: `1px solid ${focused ? 'var(--clay)' : 'transparent'}`,
        borderRadius: 'var(--radius)',
        padding: '5px 10px',
        transition: 'background 0.12s, border-color 0.12s',
        cursor: 'text',
      }}
    >
      {hovered && !focused && (
        <svg width="9" height="9" fill="none" stroke="var(--stone-soft)" viewBox="0 0 24 24"
          strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
        </svg>
      )}
      <input
        type="number"
        value={value}
        min={min}
        step={step}
        onChange={e => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="cell-input"
        style={{
          width: '100%', background: 'transparent', border: 'none',
          fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 600,
          color: 'var(--ink)', textAlign: 'right',
          fontVariantNumeric: 'tabular-nums',
          padding: 0, outline: 'none', cursor: 'text',
        }}
      />
    </div>
  );
}

// ─── Gráfico em pétalas — tipos e ícones ──────────────────────────────────────

type PetalIconName = 'box' | 'tool' | 'dots';

interface PetalSegment {
  key: 'overhead' | 'material' | 'labor';
  label: string;
  icon: PetalIconName;
  angle: number;
  value: number;
  pct: number;
  g1: string;
  g2: string;
  dot: string;
  h: number;
  r: number;
  z: number;
}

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

// ─── Ícone de lápis para cabeçalhos de colunas editáveis ─────────────────────

function EditableColHeader({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 5 }}>
      <svg
        width="9" height="9"
        fill="none" stroke="currentColor"
        viewBox="0 0 24 24" strokeWidth={2.3}
        strokeLinecap="round" strokeLinejoin="round"
        style={{ opacity: 0.55, flexShrink: 0 }}
      >
        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
      </svg>
      {children}
    </div>
  );
}

// ─── Separadores de topo (Simulações / Orçamentos) ───────────────────────────

type ObraTab = 'simulacoes' | 'orcamentos';

function TabSwitcher({ active, onChange }: { active: ObraTab; onChange: (t: ObraTab) => void }) {
  const TABS: { key: ObraTab; label: string }[] = [
    { key: 'simulacoes', label: 'Simulações' },
    { key: 'orcamentos', label: 'Orçamentos' },
  ];
  return (
    <div style={{ display: 'flex', gap: 2, background: 'var(--sand)', borderRadius: 999, padding: 3 }}>
      {TABS.map(tab => {
        const isActive = active === tab.key;
        return (
          <button
            key={tab.key}
            onClick={() => onChange(tab.key)}
            className="btn--sm"
            style={{
              border: 'none', cursor: 'pointer', borderRadius: 999,
              padding: '7px 16px', fontFamily: 'var(--font-family)',
              fontSize: 13, fontWeight: 600,
              background: isActive ? '#fff' : 'transparent',
              color: isActive ? 'var(--clay)' : 'var(--stone)',
              boxShadow: isActive ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
              transition: 'background var(--transition-fast), color var(--transition-fast)',
            }}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

// ─── Props ────────────────────────────────────────────────────────────────────

interface Props {
  project: Project;
  savedBudgetId?: string;
  onBack?: (editedProject: Project, savedBudgetId?: string) => void;
  onAddDivision?: (editedProject: Project, savedBudgetId?: string) => void;
  onPreview?: (data: PDFData) => void;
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

// ─── Component ────────────────────────────────────────────────────────────────

export default function ConsolidatedBudgetView({ project, savedBudgetId, onAddDivision, onPreview }: Props) {
  const { region } = project;
  const multiplier = REGION_MULTIPLIER[region] ?? 1;
  const { withAuth } = useProtectedAction();

  const [divisions, setDivisions] = useState<ProjectDivision[]>(() => cloneDivisions(project.divisions));
  // Separadores de topo: "Simulações" mostra a tabela editável resultante do
  // questionário; "Orçamentos" mostra só a comparação com propostas de
  // empreiteiros. Simplifica a experiência do cliente separando as duas.
  const [activeTab, setActiveTab] = useState<'simulacoes' | 'orcamentos'>('simulacoes');
  // Comportamento em acordeão: nunca mais que uma divisão aberta ao mesmo
  // tempo — abrir uma fecha automaticamente qualquer outra.
  const [expandedDivision, setExpandedDivision] = useState<string | null>(() => divisions[0]?.workType ?? null);
  const divisionRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Ao expandir uma divisão, alinha-a automaticamente ao topo da janela (sempre
  // que houver espaço de scroll para tal) — em vez de deixar o cartão abrir
  // "no sítio" e ficar parcialmente fora de vista.
  useEffect(() => {
    if (!expandedDivision) return;
    divisionRefs.current[expandedDivision]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [expandedDivision]);
  const [saveMode, setSaveMode] = useState<'idle' | 'choosing' | 'saved'>('idle');
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [activeBudgetId, setActiveBudgetId] = useState<string | undefined>(savedBudgetId);
  // Um orçamento já guardado abre bloqueado — os campos só ficam editáveis depois
  // de o utilizador clicar em "Editar orçamento". Um orçamento novo (ainda por
  // guardar a primeira vez) está sempre editável.
  const [editingUnlocked, setEditingUnlocked] = useState(!savedBudgetId);
  const [targetBudget, setTargetBudget] = useState<number | undefined>(project.targetBudget ?? undefined);
  const [editingBudget, setEditingBudget] = useState(project.targetBudget == null);
  const [budgetDraft, setBudgetDraft] = useState('');
  // O budget-alvo grava-se sozinho (independente da edição dos itens, que continua
  // a exigir "Editar orçamento" + "Guardar alterações"). Sem orçamento ainda guardado
  // não há onde persistir — o valor fica só em memória até ao primeiro save geral.
  const [budgetSaveStatus, setBudgetSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [showEditBudgetTip, setShowEditBudgetTip] = useState(false);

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
    setIsDirty(true);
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
      // Preserve the original breakdown (material/labor/overhead mix) — it's the
      // reference ratio the petal chart scales against as items are edited below.
      return { ...div, budget: { ...div.budget, sections: newSections, totalPrice: newTotal } };
    }));
  };

  // ── Orçamento alvo do cliente ────────────────────────────────────────────────

  const startEditingBudget = () => {
    setBudgetDraft(targetBudget ? String(targetBudget) : '');
    setEditingBudget(true);
  };

  const persistTargetBudget = async (value: number | undefined) => {
    if (!activeBudgetId) return; // ainda por guardar — fica só em memória
    setBudgetSaveStatus('saving');
    try {
      await updateBudgetTarget(activeBudgetId, value ?? null);
      setBudgetSaveStatus('saved');
      setTimeout(() => setBudgetSaveStatus('idle'), 1800);
    } catch {
      setBudgetSaveStatus('error');
    }
  };

  const commitBudgetDraft = () => {
    const parsed = parseFloat(budgetDraft.replace(',', '.'));
    const next = Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
    setEditingBudget(false);
    if (next === targetBudget) return;
    setTargetBudget(next);
    void persistTargetBudget(next);
  };

  // ── Totais reativos ──────────────────────────────────────────────────────────

  const allItems      = divisions.flatMap(d => d.budget.sections.flatMap(s => s.items));
  const grandTotal    = allItems.reduce((sum, i) => sum + i.totalPrice * multiplier, 0);

  // Items don't carry their own material/labor/overhead split (they're a single
  // edited totalPrice each), so as a division's items are edited we scale its
  // original breakdown proportionally to the current total — this keeps the
  // petal chart's mix moving with edits instead of staying frozen at the
  // system's initial estimate.
  const divisionBreakdown = divisions.map(d => {
    const bd = d.budget.breakdown;
    const originalTotal = bd ? bd.material + bd.labor + bd.overhead : 0;
    const currentTotal = d.budget.sections.flatMap(s => s.items).reduce((sum, i) => sum + i.totalPrice, 0);
    const scale = bd && originalTotal > 0 ? currentTotal / originalTotal : 0;
    return {
      material: (bd?.material ?? 0) * scale,
      labor:    (bd?.labor    ?? 0) * scale,
      overhead: (bd?.overhead ?? 0) * scale,
    };
  });
  const materialTotal = divisionBreakdown.reduce((sum, bd) => sum + bd.material * multiplier, 0);
  const laborTotal    = divisionBreakdown.reduce((sum, bd) => sum + bd.labor    * multiplier, 0);
  const overheadTotal = divisionBreakdown.reduce((sum, bd) => sum + bd.overhead * multiplier, 0);
  const materialPct   = grandTotal > 0 ? Math.round((materialTotal  / grandTotal) * 100) : 0;
  const laborPct      = grandTotal > 0 ? Math.round((laborTotal     / grandTotal) * 100) : 0;
  const overheadPct   = grandTotal > 0 ? Math.round((overheadTotal  / grandTotal) * 100) : 0;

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

  const handleDeleteContractorBudget = async (cb: ContractorBudgetWithItems) => {
    if (!confirm(`Eliminar o orçamento de "${cb.contractor_name}"? Esta ação não pode ser desfeita.`)) return;
    await deleteContractorBudget(cb.id);
    setContractorBudgets(prev => prev.filter(c => c.id !== cb.id));
  };

  const divisionCount = divisions.length;
  const title = divisionCount === 1
    ? `Orçamento ${divisions[0].label}`
    : `Obra Completa · ${divisionCount} divisões`;

  // ── Gráfico em pétalas (distribuição do orçamento) ──────────────────────────

  const fmtRound = (n: number) => `${Math.round(n).toLocaleString('pt-PT')} €`;

  // As 3 posições (ângulos) do gráfico mantêm-se exatamente as mesmas — o que muda é
  // qual categoria ocupa cada uma: a de maior valor vai sempre para o meio (0°), a de
  // menor valor para a esquerda (-50°), ficando a intermédia à direita (50°).
  const petalsByValue = ([
    { key: 'overhead', label: 'Custos indiretos', icon: 'dots', value: overheadTotal, pct: overheadPct, g1: '#A79279', g2: '#75634E', dot: '#8C7A63' },
    { key: 'material',  label: 'Materiais',        icon: 'box',  value: materialTotal, pct: materialPct,  g1: '#7690AC', g2: '#47637F', dot: '#4F6D8C' },
    { key: 'labor',     label: 'Mão de obra',      icon: 'tool', value: laborTotal,    pct: laborPct,     g1: '#6F9576', g2: '#3E6647', dot: '#4C7A55' },
  ] as const).slice().sort((a, b) => a.value - b.value);
  const ANGLE_BY_RANK = [-50, 50, 0]; // menor→esquerda, intermédio→direita, maior→meio
  const petals: PetalSegment[] = petalsByValue.map((seg, i) => {
    const angle = ANGLE_BY_RANK[i];
    const h = petalHeightPx(seg.pct);
    return { ...seg, angle, h, r: PETAL_RIN + h / 2, z: Math.round(h / 10) };
  });

  const legendItems = [
    petals.find(p => p.key === 'material')!,
    petals.find(p => p.key === 'labor')!,
    petals.find(p => p.key === 'overhead')!,
  ];

  // ── Comparação com o orçamento definido pelo cliente ────────────────────────

  const marginAmount = targetBudget != null ? targetBudget - grandTotal : 0;
  const marginColor  = marginAmount >= 0 ? '#4C7A55' : '#B4453A';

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
    onPreview?.({ sections, title, region, multiplier, materialTotal, laborTotal, overheadTotal, grandTotal });
  };

  const confirmSaved = () => {
    setIsDirty(false);
    setEditingUnlocked(false);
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
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Erro ao guardar');
    } finally {
      setIsSaving(false);
    }
  };

  const toggleCollapse = (key: string) =>
    setExpandedDivision(cur => (cur === key ? null : key));

  // ── Estilos partilhados ──────────────────────────────────────────────────────

  const thStyle: React.CSSProperties = {
    fontFamily: 'var(--font-mono)',
    fontWeight: 500,
    fontSize: 10,
    color: 'var(--stone)',
    textTransform: 'uppercase',
    letterSpacing: '0.09em',
  };

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <div style={{ background: '#f5f0ea', fontFamily: 'var(--font-family)', paddingTop: HEADER_HEIGHT, paddingBottom: 96, minHeight: `calc(100vh - ${NAVBAR_HEIGHT}px)` }}>

      {/* ── Cabeçalho da página — fixo, por baixo da navbar global (que já é
          sticky, top:0, 70px), por isso começa em top: NAVBAR_HEIGHT. O
          contentor da página acima reserva HEADER_HEIGHT de paddingTop para o
          conteúdo não ficar tapado por baixo dele (a navbar já reserva o seu
          próprio espaço por estar em fluxo normal, sticky em vez de fixed). */}
      <div style={{
        position: 'fixed', top: NAVBAR_HEIGHT, left: 0, right: 0, zIndex: 20,
        background: 'rgba(255,255,255,0.9)', backdropFilter: 'blur(10px)', borderBottom: '1px solid rgba(0,0,0,0.06)', padding: '14px 64px 18px',
        // Promove a camada a composição GPU estável: sem isto, o backdrop-filter
        // (caro de recalcular) atrasa-se em scroll rápido/forçado e o cabeçalho
        // fixo chega a mostrar-se momentaneamente desalinhado (o "vão" nas
        // extremidades do scroll).
        transform: 'translateZ(0)', willChange: 'transform',
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24 }}>
          <div>
            <h1 style={{ fontSize: 26, fontWeight: 500, letterSpacing: -0.5, color: 'var(--color-text-primary)', margin: 0, lineHeight: 1.1 }}>{title}</h1>
          </div>
          <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 20 }}>
            <TabSwitcher active={activeTab} onChange={setActiveTab} />
            {activeTab === 'simulacoes' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {/* Orçamento já guardado, sem alterações pendentes: mostra "Editar simulação"
                    para desbloquear os campos — o "Guardar" fica no rodapé. */}
                {activeBudgetId && !isDirty && !editingUnlocked && saveMode === 'idle' && (
                  <button
                    onClick={() => withAuth(() => setEditingUnlocked(true))}
                    className="btn btn--sm"
                    style={{ display: 'flex', alignItems: 'center', gap: 6, borderRadius: 999, background: 'rgba(217,119,66,0.10)', color: 'var(--clay)' }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'rgba(217,119,66,0.17)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'rgba(217,119,66,0.10)')}
                  >
                    <svg width="13" height="13" fill="none" stroke="var(--clay)" viewBox="0 0 24 24" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                    </svg>
                    Editar simulação
                  </button>
                )}
                <button
                  onClick={handlePreview}
                  className="btn btn--sm"
                  style={{ display: 'flex', alignItems: 'center', gap: 6, borderRadius: 999, background: 'rgba(217,119,66,0.10)', color: 'var(--clay)' }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'rgba(217,119,66,0.17)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'rgba(217,119,66,0.10)')}
                >
                  <svg width="14" height="14" fill="none" stroke="var(--clay)" viewBox="0 0 24 24" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
                  </svg>
                  Pré-visualizar
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Corpo: cartões de divisão à esquerda, card do gráfico de distribuição à
          direita — CSS Grid (não flex) porque precisamos que o card resolva
          `height: 100%` contra a altura real da linha (a altura da coluna de
          cartões); em flexbox essa percentagem não resolve quando o container tem
          altura automática (fica 0), no Grid resolve corretamente. O card continua
          a vir depois dos cartões no código, mas usa `order` CSS para se manter
          visualmente à direita; os cartões ocupam a coluna flexível (1fr). ── */}
      <div style={{ display: 'grid', gridTemplateColumns: activeTab === 'simulacoes' ? `minmax(0, 1fr) minmax(0, ${CARD_DESIGN_WIDTH}px)` : '1fr', alignItems: 'stretch', gap: 24, padding: '20px 64px 40px' }}>

        {/* Card: gráfico e legenda nas proporções exatas do ficheiro de referência,
            escalado uniformemente (CSS puro, container query) para caber no espaço
            disponível sem transbordar. position: fixed (não sticky) — a coluna de
            cartões à esquerda continua a reservar-lhe o espaço no grid (2ª coluna,
            sem item lá dentro, mas o track continua a existir), mas o card em si
            fica sempre exatamente à mesma posição/tamanho no ecrã, com a MESMA
            margem (CARD_MARGIN) do cabeçalho e do rodapé — nunca se mexe, nem
            sequer no fim do scroll (ao contrário de sticky, que "descola" perto do
            fim do seu contentor). */}
        {activeTab === 'simulacoes' && (
        <div style={{
          position: 'fixed', top: NAVBAR_HEIGHT + HEADER_HEIGHT + CARD_MARGIN, right: 64,
          width: `min(${CARD_DESIGN_WIDTH}px, calc(100vw - 128px))`,
          height: `calc(100vh - ${NAVBAR_HEIGHT + HEADER_HEIGHT + CARD_MARGIN + FOOTER_HEIGHT + CARD_MARGIN}px)`,
          containerType: 'inline-size',
        } as React.CSSProperties}>
        {/* Moldura branca do card — preenche todo o contentor acima (que já fica
            perto do friso de cima e do friso de baixo, com a margem fixa definida
            pelo sticky top / maxHeight), independentemente do tamanho do
            conteúdo lá dentro. */}
        <div style={{
          position: 'absolute', inset: 0,
          background: '#ffffff',
          borderRadius: 28,
          boxShadow: '0 30px 80px -42px rgba(70,60,45,0.3), 0 4px 18px -10px rgba(70,60,45,0.12)',
        }}>
          {/* Conteúdo (título + legenda + gráfico) — largura de desenho inalterada
              (454), escalado só em função da largura disponível, alinhado ao
              topo da moldura acima. */}
          <div style={{
            position: 'absolute', top: 0, right: 0,
            width: CARD_DESIGN_WIDTH, height: 'auto',
            transform: `scale(${CARD_SCALE_CSS})`,
            transformOrigin: 'top right',
            padding: '22px 22px 24px',
          } as React.CSSProperties}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>

          {/* Título */}
          <div style={{ fontSize: 15, fontWeight: 700, color: '#2c2a26', letterSpacing: '-0.01em' }}>
            Distribuição do seu orçamento
          </div>

          {/* Legenda — em linha, centrada com o gráfico, alinhada verticalmente ao centro */}
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {legendItems.map(item => (
              <div key={item.key} style={{ textAlign: 'left' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 11, height: 11, borderRadius: 3, background: item.dot, flexShrink: 0 }} />
                  <span style={{ fontSize: 14, fontWeight: 600, color: '#2c2a26', whiteSpace: 'nowrap' }}>{item.label}</span>
                </div>
                <div style={{ fontSize: 14, fontWeight: 500, color: '#6f6a61', marginTop: 1, whiteSpace: 'nowrap' }}>
                  <Money value={item.value} />
                </div>
              </div>
            ))}
          </div>

            {/* Gráfico em pétalas — caixa 250×190, conteúdo escalado a partir de uma tela nativa de 430×430 */}
            <div style={{ position: 'relative', flexShrink: 0, width: PETAL_CHART_WIDTH, height: PETAL_CHART_HEIGHT }}>
              <div style={{
                position: 'absolute', left: PETAL_CANVAS_OFFSET_X, top: PETAL_CANVAS_OFFSET_Y,
                width: PETAL_CANVAS, height: PETAL_CANVAS,
                transform: `scale(${PETAL_CANVAS_SCALE})`, transformOrigin: '0 0',
              }}>
                {petals.map(seg => (
                  <div
                    key={seg.key}
                    style={{
                      position: 'absolute', left: '50%', top: '58%',
                      transform: `translate(-50%,-50%) rotate(${seg.angle}deg) translateY(-${seg.r}px)`,
                      zIndex: seg.z,
                    }}
                  >
                    <div style={{
                      width: PETAL_WIDTH, height: seg.h, borderRadius: '63px 63px 30px 30px',
                      background: `linear-gradient(155deg, ${seg.g1} 0%, ${seg.g2} 100%)`,
                      boxShadow: `0 22px 36px -20px ${seg.g2}cc`,
                      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start',
                      paddingTop: 22,
                      transform: `rotate(${-seg.angle}deg)`,
                    }}>
                      <div style={{ width: 42, height: 42, borderRadius: '50%', background: 'rgba(255,255,255,0.16)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <PetalIcon icon={seg.icon} size={23} />
                      </div>
                      <div style={{ marginTop: 8, fontSize: 20, fontWeight: 700, color: '#fff', letterSpacing: '-0.01em', textShadow: '0 1px 2px rgba(0,0,0,0.15)' }}>
                        {seg.pct}%
                      </div>
                    </div>
                  </div>
                ))}

                {/* Círculo central */}
                <div style={{
                  position: 'absolute', left: '50%', top: '58%', transform: 'translate(-50%,-50%)',
                  width: PETAL_CENTER_SIZE, height: PETAL_CENTER_SIZE, borderRadius: '50%', background: '#ffffff',
                  boxShadow: '0 18px 40px -18px rgba(60,40,10,0.28), inset 0 0 0 7px #faf7f2',
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  textAlign: 'center', zIndex: 30,
                }}>
                  <div style={{ fontSize: 10, fontWeight: 600, color: '#9a948a', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 1 }}>
                    previsto
                  </div>
                  <div style={{ fontSize: 33, fontWeight: 700, color: '#C15C39', lineHeight: 1, letterSpacing: '-0.02em' }}>
                    {fmtRound(grandTotal)}
                  </div>
                </div>

                {/* Budget e margem — fora do círculo, imediatamente abaixo. É também
                    aqui que se define/edita o orçamento-alvo: sem budget (ou a editar),
                    mostra-se a caixa; com budget definido, mostra-se o valor + a
                    diferença, com um ícone de editar a laranja ao lado. */}
                <div style={{
                  position: 'absolute', left: '50%', top: 'calc(58% + 84px)', transform: 'translateX(-50%)',
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, whiteSpace: 'nowrap', zIndex: 30,
                }}>
                  {(targetBudget == null || editingBudget) ? (
                    <input
                      type="number"
                      autoFocus
                      min={0}
                      step={100}
                      value={budgetDraft}
                      placeholder="Budget (€)"
                      onChange={e => setBudgetDraft(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') commitBudgetDraft(); if (e.key === 'Escape') setEditingBudget(false); }}
                      onBlur={commitBudgetDraft}
                      style={{
                        width: 210, fontSize: 26, fontWeight: 600, textAlign: 'center',
                        color: '#2c2a26', border: '1.5px solid #C15C39', borderRadius: 12,
                        padding: '10px 14px', outline: 'none', fontFamily: 'inherit',
                      }}
                    />
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                      <div style={{ fontSize: 30, fontWeight: 600, color: '#9a948a', letterSpacing: '-0.01em' }}>
                        {fmtRound(targetBudget)} <span style={{ fontSize: 17, fontWeight: 500 }}>budget</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 22, fontWeight: 600, color: marginColor }}>
                        <span style={{ fontSize: 24, lineHeight: 1 }}>{marginAmount >= 0 ? '↓' : '↑'}</span>
                        {fmtRound(Math.abs(marginAmount))} {marginAmount >= 0 ? 'margem' : 'acima'}
                      </div>
                      <div
                        style={{ position: 'relative', display: 'flex', flexShrink: 0 }}
                        onMouseEnter={() => setShowEditBudgetTip(true)}
                        onMouseLeave={() => setShowEditBudgetTip(false)}
                      >
                        <button
                          onClick={startEditingBudget}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, display: 'flex', color: '#C15C39' }}
                        >
                          <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                          </svg>
                        </button>
                        <div style={{
                          position: 'absolute', left: '50%', bottom: 'calc(100% + 10px)',
                          transform: `translateX(-50%) translateY(${showEditBudgetTip ? '0' : '4px'})`,
                          background: '#2c2a26', color: '#fff', fontSize: 15, fontWeight: 500,
                          padding: '7px 12px', borderRadius: 8, whiteSpace: 'nowrap',
                          boxShadow: '0 8px 20px -6px rgba(0,0,0,0.35)',
                          opacity: showEditBudgetTip ? 1 : 0,
                          pointerEvents: 'none',
                          transition: 'opacity 0.15s ease, transform 0.15s ease',
                          zIndex: 40,
                        }}>
                          editar budget
                          <div style={{
                            position: 'absolute', top: '100%', left: '50%', transform: 'translateX(-50%)',
                            width: 0, height: 0,
                            borderLeft: '5px solid transparent', borderRight: '5px solid transparent',
                            borderTop: '5px solid #2c2a26',
                          }} />
                        </div>
                      </div>
                    </div>
                  )}

                  {activeBudgetId && budgetSaveStatus !== 'idle' && (
                    <div style={{
                      fontSize: 17, fontWeight: 500, whiteSpace: 'nowrap',
                      color: budgetSaveStatus === 'error' ? '#B4453A' : '#9a948a',
                    }}>
                      {budgetSaveStatus === 'saving' && 'a guardar…'}
                      {budgetSaveStatus === 'saved' && 'budget guardado'}
                      {budgetSaveStatus === 'error' && 'erro ao guardar budget'}
                    </div>
                  )}
                </div>
              </div>
            </div>

          </div>
        </div>
        </div>
        </div>
        )}

        {/* Coluna esquerda — cartões expansíveis por divisão, ordenados visualmente
            antes do card acima (order: 1 < order: 2 no wrapper grid). */}
        <div style={{ minWidth: 0, order: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>

        {divisions.map((division, di) => {
          const divItems    = division.budget.sections.flatMap(s => s.items);
          const divTotal    = divItems.reduce((sum, i) => sum + i.totalPrice * multiplier, 0);
          const bd          = division.budget.breakdown;
          // Scale the original material/labor/overhead mix to the current (possibly
          // edited) division total — see the grand-total breakdown above for why.
          const bdOriginalTotal = bd ? bd.material + bd.labor + bd.overhead : 0;
          const bdScale     = bd && bdOriginalTotal > 0 ? (divTotal / multiplier) / bdOriginalTotal : 0;
          const divMaterial = bd ? bd.material * bdScale * multiplier : divItems.reduce((sum, i) => sum + (i.materialCost ?? (i.category === 'material' ? i.totalPrice : 0)) * multiplier, 0);
          const divLabor    = bd ? bd.labor    * bdScale * multiplier : divItems.reduce((sum, i) => sum + (i.laborCost    ?? (i.category === 'labor'    ? i.totalPrice : 0)) * multiplier, 0);
          const divOverhead = bd ? bd.overhead * bdScale * multiplier : divItems.reduce((sum, i) => sum + (i.overheadCost ?? 0) * multiplier, 0);
          const isCollapsed = expandedDivision !== division.workType;

          return (
            <div
              key={division.workType}
              ref={el => { divisionRefs.current[division.workType] = el; }}
              style={{
                background: '#ffffff',
                borderRadius: 16,
                boxShadow: '0 2px 24px rgba(26,26,24,0.07)',
                overflow: 'hidden',
                // O cabeçalho da página (navbar + título) fica fixo por cima do
                // conteúdo — sem esta margem, scrollIntoView alinha o topo do
                // cartão exatamente com o topo da janela, escondendo-o atrás
                // desse cabeçalho em vez de o revelar.
                scrollMarginTop: NAVBAR_HEIGHT + HEADER_HEIGHT + CARD_MARGIN,
              }}
            >

              {/* ── Cabeçalho ─────────────────────────────────────────────── */}
              <button
                onClick={() => toggleCollapse(division.workType)}
                style={{
                  width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '22px 28px',
                  background: 'transparent',
                  border: 'none', borderBottom: isCollapsed ? 'none' : '1px solid rgba(26,26,24,0.07)',
                  cursor: 'pointer', textAlign: 'left',
                  transition: 'background var(--transition-fast)',
                }}
                onMouseEnter={e => (e.currentTarget.style.background = '#faf8f5')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
              >
                {/* Esquerda */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <div style={{
                    width: 36, height: 36, borderRadius: 8, flexShrink: 0,
                    background: 'var(--clay)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, color: '#fff' }}>
                      {di + 1}
                    </span>
                  </div>
                  <div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--stone-soft)', textTransform: 'uppercase', letterSpacing: '0.09em', marginBottom: 3 }}>
                      Divisão {di + 1}
                    </div>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 600, color: 'var(--ink)', letterSpacing: '-0.025em', lineHeight: 1 }}>
                      {division.label}
                    </div>
                  </div>
                </div>

                {/* Direita */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                  <span style={{
                    fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--stone)',
                    background: 'var(--sand)', borderRadius: 4, padding: '3px 9px',
                  }}>
                    {divItems.length} {divItems.length === 1 ? 'item' : 'itens'}
                  </span>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--stone-soft)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 3 }}>
                      Subtotal
                    </div>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, color: 'var(--clay)', letterSpacing: '-0.035em', lineHeight: 1 }}>
                      <Money value={divTotal} />
                    </div>
                  </div>
                  <svg width="15" height="15" fill="none" stroke="var(--stone-soft)" viewBox="0 0 24 24"
                    style={{ transition: 'transform var(--transition-base)', transform: isCollapsed ? 'rotate(-90deg)' : 'none', flexShrink: 0 }}>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </button>

              {/* ── Corpo ─────────────────────────────────────────────────── */}
              {!isCollapsed && (
                <>
                {activeTab === 'simulacoes' ? (
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid rgba(26,26,24,0.07)', background: '#faf8f5' }}>
                        <th style={{ ...thStyle, textAlign: 'left',   padding: '9px 16px 9px 28px', width: '34%' }}>Descrição</th>
                        <th style={{ ...thStyle, textAlign: 'right',  padding: '9px 16px', width: '1%', whiteSpace: 'nowrap' }}>
                          {editingUnlocked ? <EditableColHeader>Quant.</EditableColHeader> : 'Quant.'}
                        </th>
                        <th style={{ ...thStyle, textAlign: 'center', padding: '9px 16px', width: '1%', whiteSpace: 'nowrap' }}>Unid.</th>
                        <th style={{ ...thStyle, textAlign: 'right',  padding: '9px 16px', width: '1%', whiteSpace: 'nowrap' }}>
                          {editingUnlocked ? <EditableColHeader>Preço unid.</EditableColHeader> : 'Preço unid.'}
                        </th>
                        {/* Espaço vazio, flexível — absorve o espaço sobrante e empurra o grupo
                            Material/Mão de obra/Indiretos/Total para a direita, mantendo
                            Quant./Unid./Preço unid. encostados à Descrição, à esquerda. Sem
                            linha divisória. */}
                        <th aria-hidden style={{ minWidth: 56 }} />
                        <th style={{ ...thStyle, textAlign: 'right',  padding: '9px 32px', width: '1%', whiteSpace: 'nowrap' }}>Material</th>
                        <th style={{ ...thStyle, textAlign: 'right',  padding: '9px 32px', width: '1%', whiteSpace: 'nowrap' }}>Mão de obra</th>
                        <th style={{ ...thStyle, textAlign: 'right',  padding: '9px 32px', width: '1%', whiteSpace: 'nowrap' }}>Indiretos</th>
                        <th style={{ ...thStyle, textAlign: 'right',  padding: '9px 28px 9px 32px', width: '1%', whiteSpace: 'nowrap' }}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {division.budget.sections.map((section, si) => (
                        <>
                          {/* Separador de secção */}
                          <tr key={`s-${si}`} style={{ borderTop: si > 0 ? '1px solid rgba(26,26,24,0.06)' : undefined }}>
                            <td colSpan={9} style={{ padding: '14px 28px 6px' }}>
                              <span style={{
                                fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 500,
                                color: 'var(--stone-soft)', textTransform: 'uppercase', letterSpacing: '0.12em',
                                paddingLeft: 10, borderLeft: '2px solid rgba(26,26,24,0.14)',
                              }}>
                                {section.title}
                              </span>
                            </td>
                          </tr>

                          {/* Itens */}
                          {section.items.map((item, ii) => (
                            <tr
                              key={`i-${si}-${ii}`}
                              style={{ borderBottom: '1px solid rgba(26,26,24,0.05)', transition: 'background var(--transition-fast)' }}
                              onMouseEnter={e => (e.currentTarget.style.background = '#faf8f5')}
                              onMouseLeave={e => (e.currentTarget.style.background = '')}
                            >
                              {/* Descrição */}
                              <td style={{ padding: '11px 16px 11px 28px' }}>
                                <span style={{ fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--ink)', fontWeight: 400 }}>
                                  {item.name}
                                </span>
                              </td>

                              {/* Quantidade — editável */}
                              <td style={{ padding: editingUnlocked ? '5px 6px' : '5px 0', whiteSpace: 'nowrap' }}>
                                {editingUnlocked && item.editableFields.includes('quantity') ? (
                                  <CellInput
                                    value={item.quantity} min={0} step={0.01}
                                    onChange={v => updateItem(di, si, ii, { quantity: parseFloat(v) || 0 })}
                                  />
                                ) : (
                                  <span style={{ display: 'block', textAlign: 'right', padding: '5px 16px', fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--stone)' }}>
                                    {item.quantity % 1 === 0 ? item.quantity : item.quantity.toFixed(2)}
                                  </span>
                                )}
                              </td>

                              {/* Unidade */}
                              <td style={{ padding: '11px 16px', fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--stone-soft)', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                {UNIT_LABEL[item.unit] ?? item.unit}
                              </td>

                              {/* Preço unitário — editável */}
                              <td style={{ padding: editingUnlocked ? '5px 6px' : '5px 0', whiteSpace: 'nowrap' }}>
                                {editingUnlocked && item.editableFields.includes('unitPrice') ? (
                                  <CellInput
                                    value={parseFloat((item.unitPrice * multiplier).toFixed(2))} min={0} step={0.01}
                                    onChange={v => updateItem(di, si, ii, { unitPrice: (parseFloat(v) || 0) / multiplier })}
                                  />
                                ) : (
                                  <span style={{ display: 'block', textAlign: 'right', padding: '5px 16px', fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--stone)' }}>
                                    <Money value={item.unitPrice * multiplier} />
                                  </span>
                                )}
                              </td>

                              {/* Espaço vazio — separa visualmente o grupo Quant./Unid./Preço unid.
                                  do grupo Material/Mão de obra/Indiretos/Total, sem linha divisória. */}
                              <td aria-hidden />

                              {/* Material — custo real do item (pode coexistir com mão de obra
                                  no mesmo item, ex: um equipamento + a sua instalação) */}
                              <td style={{ padding: '11px 32px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--stone)' }}>
                                  {(() => {
                                    const v = item.materialCost ?? (item.category === 'material' ? item.totalPrice : 0);
                                    return v > 0 ? <Money value={v * multiplier} /> : <span style={{ color: 'var(--stone-soft)' }}>—</span>;
                                  })()}
                                </span>
                              </td>

                              {/* Mão de obra — custo real do item */}
                              <td style={{ padding: '11px 32px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--stone)' }}>
                                  {(() => {
                                    const v = item.laborCost ?? (item.category === 'labor' ? item.totalPrice : 0);
                                    return v > 0 ? <Money value={v * multiplier} /> : <span style={{ color: 'var(--stone-soft)' }}>—</span>;
                                  })()}
                                </span>
                              </td>

                              {/* Indiretos — custo real do item */}
                              <td style={{ padding: '11px 32px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--stone)' }}>
                                  {(item.overheadCost ?? 0) > 0 ? <Money value={item.overheadCost! * multiplier} /> : <span style={{ color: 'var(--stone-soft)' }}>—</span>}
                                </span>
                              </td>

                              {/* Total da linha */}
                              <td style={{ padding: '11px 28px 11px 32px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, color: 'var(--ink)', letterSpacing: '-0.01em' }}>
                                  <Money value={item.totalPrice * multiplier} />
                                </span>
                              </td>
                            </tr>
                          ))}
                        </>
                      ))}
                    </tbody>

                    {/* ── Totalizadores — Material, Mão de obra e Indiretos ficam debaixo
                        das suas próprias colunas, na mesma ordem do cabeçalho. ── */}
                    {(divMaterial > 0 || divLabor > 0 || divOverhead > 0) && (
                      <tfoot>
                        <tr style={{ borderTop: '1px solid rgba(26,26,24,0.09)', background: '#faf8f5' }}>
                          <td colSpan={4} />
                          <td aria-hidden />
                          <td style={{ padding: '12px 32px', textAlign: 'left', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ width: 8, height: 8, borderRadius: 2, background: '#4F6D8C', flexShrink: 0 }} />
                              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--stone-soft)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Materiais</span>
                            </div>
                            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, color: 'var(--ink)', letterSpacing: '-0.01em', marginTop: 2 }}>
                              <Money value={divMaterial} />
                            </div>
                          </td>
                          <td style={{ padding: '12px 32px', textAlign: 'left', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ width: 8, height: 8, borderRadius: 2, background: '#4C7A55', flexShrink: 0 }} />
                              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--stone-soft)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Mão de obra</span>
                            </div>
                            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, color: 'var(--ink)', letterSpacing: '-0.01em', marginTop: 2 }}>
                              <Money value={divLabor} />
                            </div>
                          </td>
                          <td style={{ padding: '12px 32px', textAlign: 'left', whiteSpace: 'nowrap' }}>
                            {divOverhead > 0 && (
                              <>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <span style={{ width: 8, height: 8, borderRadius: 2, background: '#8C7A63', flexShrink: 0 }} />
                                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--stone-soft)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Indiretos</span>
                                </div>
                                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, color: 'var(--ink)', letterSpacing: '-0.01em', marginTop: 2 }}>
                                  <Money value={divOverhead} />
                                </div>
                              </>
                            )}
                          </td>
                          <td aria-hidden />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                ) : (
                  <>
                    {activeBudgetId && divisionIdMap[division.workType] !== undefined ? (
                      <BudgetComparisonView
                        divisionLabel={division.label}
                        items={buildAlineas(division)}
                        contractorBudgets={contractorBudgets.filter(cb => cb.division_id === divisionIdMap[division.workType])}
                        onAdd={() => withAuth(() => setContractorForm({
                          divisionId: divisionIdMap[division.workType],
                          divisionLabel: division.label,
                          items: buildAlineas(division),
                        }))}
                        onEdit={cb => setContractorForm({
                          divisionId: divisionIdMap[division.workType],
                          divisionLabel: division.label,
                          items: buildAlineas(division),
                          existing: cb,
                        })}
                        onDelete={handleDeleteContractorBudget}
                      />
                    ) : !activeBudgetId ? (
                      <div style={{ padding: '24px 28px', textAlign: 'center', color: 'var(--stone-soft)', fontSize: 14 }}>
                        Guarde o orçamento para poder comparar com propostas de empreiteiros.
                      </div>
                    ) : null}
                  </>
                )}
                </>
              )}
            </div>
          );
        })}
        </div>

      </div>

      {contractorForm && (
        <ContractorBudgetForm
          divisionLabel={contractorForm.divisionLabel}
          items={contractorForm.items}
          existing={contractorForm.existing}
          onSave={handleSaveContractorBudget}
          onClose={() => setContractorForm(null)}
        />
      )}

      {/* ── Rodapé fixo ─────────────────────────────────────────────────────── */}
      <div style={{
        position: 'fixed', bottom: 0, left: 0, right: 0,
        background: 'rgba(255,255,255,0.92)',
        backdropFilter: 'blur(12px)',
        borderTop: '1px solid rgba(26,26,24,0.08)',
        display: 'flex', alignItems: 'center',
        padding: '0 64px', height: 64, zIndex: 10,
        transform: 'translateZ(0)', willChange: 'transform',
      }}>
        <div style={{ flex: 1, display: 'flex', alignItems: 'baseline', gap: 12 }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--stone)' }}>Total estimado</span>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 700, letterSpacing: '-0.04em', color: 'var(--ink)' }}>
            <Money value={grandTotal} />
          </span>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          {/* Guardar — com popover de escolha quando é orçamento já guardado. Fica à
              esquerda de "Adicionar divisão" enquanto se está a editar o orçamento.
              Só faz sentido no separador Simulações (edição de itens). */}
          {activeTab === 'simulacoes' && (
          <div style={{ position: 'relative' }}>

            {saveMode === 'choosing' && (
              <div style={{
                position: 'absolute',
                bottom: 'calc(100% + 10px)',
                right: 0,
                background: 'var(--color-bg-card)',
                border: '1px solid var(--color-border-card)',
                borderRadius: 'var(--radius-card)',
                boxShadow: '0 8px 32px rgba(0,0,0,0.14)',
                overflow: 'hidden',
                minWidth: 240,
                zIndex: 50,
              }}>
                <div style={{ padding: '10px 14px 8px', fontSize: 11, fontWeight: 600, color: 'var(--color-text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.07em', borderBottom: '1px solid var(--color-border-subtle)' }}>
                  Guardar alterações como…
                </div>
                <button
                  onClick={handleUpdate}
                  style={{
                    width: '100%', display: 'flex', alignItems: 'center', gap: 10,
                    padding: '12px 16px',
                    background: 'none', border: 'none', cursor: 'pointer',
                    textAlign: 'left', fontFamily: 'var(--font-family)',
                    transition: 'background var(--transition-fast)',
                    borderBottom: '1px solid var(--color-border-subtle)',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--color-bg-surface)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'none')}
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
                  style={{
                    width: '100%', display: 'flex', alignItems: 'center', gap: 10,
                    padding: '12px 16px',
                    background: 'none', border: 'none', cursor: 'pointer',
                    textAlign: 'left', fontFamily: 'var(--font-family)',
                    transition: 'background var(--transition-fast)',
                    borderBottom: '1px solid var(--color-border-subtle)',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--color-bg-surface)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'none')}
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
                  style={{
                    width: '100%', padding: '9px 16px',
                    background: 'none', border: 'none', cursor: 'pointer',
                    fontSize: 13, color: 'var(--color-text-tertiary)',
                    fontFamily: 'var(--font-family)',
                    transition: 'background var(--transition-fast)',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--color-bg-surface)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'none')}
                >
                  Cancelar
                </button>
              </div>
            )}

            {saveError && (
              <span style={{ fontSize: 12, color: '#dc2626', marginRight: 4 }}>
                {saveError}
              </span>
            )}
            {/* Guardar alterações — só aparece quando há algo para desbloquear/guardar:
                no estado "guardado, por editar" o slot fica vazio (tal como acontecia
                antes), porque a ação equivalente é agora "Editar simulação" no
                cabeçalho, ao lado de "Pré-visualizar". */}
            {!(activeBudgetId && !isDirty && !editingUnlocked && saveMode === 'idle') && (
              <button
                className={saveMode === 'saved' ? 'btn btn-secondary' : 'btn btn-primary'}
                onClick={() => withAuth(handleSaveClick)}
                disabled={isSaving || (!!activeBudgetId && !isDirty && saveMode === 'idle')}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  transition: 'opacity 0.2s',
                  opacity: (isSaving || (!!activeBudgetId && !isDirty && saveMode === 'idle')) ? 0.4 : undefined,
                  cursor: (isSaving || (!!activeBudgetId && !isDirty && saveMode === 'idle')) ? 'not-allowed' : undefined,
                }}
              >
                {isSaving ? (
                  <>
                    <svg width="13" height="13" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ animation: 'spin 1s linear infinite' }}>
                      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                    </svg>
                    A guardar…
                  </>
                ) : saveMode === 'saved' ? (
                  <>
                    <svg width="13" height="13" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    Guardado
                  </>
                ) : (
                  <>
                    <svg width="13" height="13" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                      <polyline points="17 21 17 13 7 13 7 21" />
                      <polyline points="7 3 7 8 15 8" />
                    </svg>
                    {activeBudgetId ? 'Guardar alterações' : 'Guardar'}
                  </>
                )}
              </button>
            )}
          </div>
          )}
          {onAddDivision && (
            <button
              className="btn btn-primary"
              onClick={() => withAuth(() => onAddDivision(editedProject, activeBudgetId))}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <svg width="13" height="13" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 4v16m8-8H4" />
              </svg>
              Adicionar divisão
            </button>
          )}
          <button
            disabled
            className="btn btn-secondary"
            style={{ opacity: 0.45, cursor: 'not-allowed', display: 'flex', alignItems: 'center', gap: 6 }}
          >
            Pedir orçamentos
            <span style={{
              fontSize: 10, fontWeight: 600, letterSpacing: '0.05em',
              textTransform: 'uppercase',
              background: 'rgba(0,0,0,0.07)',
              borderRadius: 4,
              padding: '2px 5px',
            }}>
              em breve
            </span>
          </button>
        </div>
      </div>

    </div>
  );
}
