import { useState } from 'react';
import type { Project, ProjectDivision, BudgetItem, Unit } from '../../types';
import type { PDFData } from '../../utils/exportPDF';
import {
  createClientBudget,
  updateClientBudget,
  type DivisionToSave,
} from '../../services/clientBudgetService';
import { useProtectedAction } from '../../hooks/useProtectedAction';

const REGION_MULTIPLIER = {
  Norte:     1.000,
  Centro:    1.075,
  LisboaSul: 1.175,
} as const;

const UNIT_LABEL: Record<Unit, string> = { m2: 'm²', ml: 'ml', un: 'un', hr: 'h', vb: 'vb' };

const fmt = (n: number) =>
  new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(n);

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

// ─── Props ────────────────────────────────────────────────────────────────────

interface Props {
  project: Project;
  savedBudgetId?: string;
  onBack?: (editedProject: Project) => void;
  onAddDivision?: (editedProject: Project) => void;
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

export default function ConsolidatedBudgetView({ project, savedBudgetId, onBack, onAddDivision, onPreview }: Props) {
  const { region } = project;
  const multiplier = REGION_MULTIPLIER[region] ?? 1;
  const { withAuth } = useProtectedAction();

  const [divisions, setDivisions] = useState<ProjectDivision[]>(() => cloneDivisions(project.divisions));
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [saveMode, setSaveMode] = useState<'idle' | 'choosing' | 'saved'>('idle');
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [activeBudgetId, setActiveBudgetId] = useState<string | undefined>(savedBudgetId);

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
      return { ...div, budget: { sections: newSections, totalPrice: newTotal } };
    }));
  };

  // ── Totais reativos ──────────────────────────────────────────────────────────

  const allItems      = divisions.flatMap(d => d.budget.sections.flatMap(s => s.items));
  const grandTotal    = allItems.reduce((sum, i) => sum + i.totalPrice * multiplier, 0);
  const materialTotal = divisions.reduce((sum, d) => sum + (d.budget.breakdown?.material ?? 0) * multiplier, 0);
  const laborTotal    = divisions.reduce((sum, d) => sum + (d.budget.breakdown?.labor    ?? 0) * multiplier, 0);
  const overheadTotal = divisions.reduce((sum, d) => sum + (d.budget.breakdown?.overhead ?? 0) * multiplier, 0);
  const materialPct   = grandTotal > 0 ? Math.round((materialTotal  / grandTotal) * 100) : 0;
  const laborPct      = grandTotal > 0 ? Math.round((laborTotal     / grandTotal) * 100) : 0;
  const overheadPct   = grandTotal > 0 ? Math.round((overheadTotal  / grandTotal) * 100) : 0;

  const divisionCount = divisions.length;
  const title = divisionCount === 1
    ? `Orçamento ${divisions[0].label}`
    : `Obra Completa · ${divisionCount} divisões`;

  // ── Gráfico de anéis concêntricos ───────────────────────────────────────────

  const fmtShort = (n: number) =>
    n >= 1_000_000 ? `€${(n / 1_000_000).toFixed(1)}M`
    : n >= 1_000   ? `€${Math.round(n / 1_000)}k`
    : `€${Math.round(n)}`;

  const chartRings = [
    { label: 'Materiais',        value: materialTotal, pct: materialPct,  color: '#5580A4', r: 38, sw: 5.5 },
    { label: 'Mão de obra',      value: laborTotal,    pct: laborPct,     color: '#2E6B4F', r: 27, sw: 5.5 },
    { label: 'Custos indiretos', value: overheadTotal, pct: overheadPct,  color: '#9B8B7A', r: 16, sw: 5.5 },
  ];

  // ── Callbacks ────────────────────────────────────────────────────────────────

  const editedProject: Project = { region, divisions };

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
      const newId = await createClientBudget(title, region, buildDivisionsPayload());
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
      await updateClientBudget(activeBudgetId!, buildDivisionsPayload());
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
      const newId = await createClientBudget(title, region, buildDivisionsPayload());
      setActiveBudgetId(newId);
      confirmSaved();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Erro ao guardar');
    } finally {
      setIsSaving(false);
    }
  };

  const toggleCollapse = (key: string) =>
    setCollapsed(c => ({ ...c, [key]: !c[key] }));

  // ── Estilos partilhados ──────────────────────────────────────────────────────

  const cardStyle: React.CSSProperties = {
    background: 'var(--color-bg-card)',
    border: '1px solid var(--color-border-card)',
    borderRadius: 'var(--radius-card)',
    overflow: 'hidden',
  };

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
    <div style={{ background: '#f5f0ea', minHeight: '100vh', fontFamily: 'var(--font-family)', paddingBottom: 96 }}>

      {/* ── Cabeçalho da página ─────────────────────────────────────────────── */}
      <div style={{ background: 'rgba(255,255,255,0.9)', backdropFilter: 'blur(10px)', borderBottom: '1px solid rgba(0,0,0,0.06)', padding: '14px 64px 18px' }}>
        {onBack && (
          <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              onClick={() => onBack(editedProject)}
              style={{ fontSize: 'var(--text-label-size)', color: 'var(--color-text-tertiary)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: 'var(--font-family)', transition: 'color var(--transition-base)' }}
              onMouseEnter={e => (e.currentTarget.style.color = 'var(--color-text-secondary)')}
              onMouseLeave={e => (e.currentTarget.style.color = 'var(--color-text-tertiary)')}
            >
              ← Início
            </button>
            <span style={{ color: 'var(--color-border-subtle)', fontSize: 'var(--text-label-size)' }}>/</span>
            <span style={{ fontSize: 'var(--text-label-size)', color: 'var(--color-text-secondary)' }}>{title}</span>
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24 }}>
          <div>
            <h1 style={{ fontSize: 36, fontWeight: 500, letterSpacing: -0.8, color: 'var(--color-text-primary)', margin: 0, lineHeight: 1.1 }}>{title}</h1>
            <p style={{ marginTop: 8, fontSize: 'var(--text-label-size)', color: 'var(--color-text-secondary)' }}>
              Estimativa · {region} · preços médios 2024/2025
            </p>
          </div>
          <button onClick={handlePreview} className="btn btn-secondary btn--sm" style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
            <svg width="14" height="14" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
            </svg>
            Pré-visualizar
          </button>
        </div>
      </div>

      {/* ── Hero: grid de 3 colunas fixas ───────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: '220px minmax(0, calc(50vw - 332px)) 1fr', gap: 48, padding: '44px 64px 40px', alignItems: 'start' }}>

        {/* Coluna 1 — Total */}
        <div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--stone)', marginBottom: 10 }}>
            Estimativa total
          </div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 52, fontWeight: 700, letterSpacing: '-0.04em', color: 'var(--clay)', lineHeight: 1, marginBottom: 8 }}>
            {fmt(grandTotal)}
          </div>
          <div style={{ fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--stone-soft)' }}>
            {divisionCount} {divisionCount === 1 ? 'divisão' : 'divisões'} · {region}
          </div>
        </div>

        {/* Coluna 2 — Barras por divisão (grid 2 col × 4 linhas) */}
        <div style={{ paddingTop: 8, display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 24, rowGap: 14 }}>
          {divisions.map((division) => {
            const dItems = division.budget.sections.flatMap(s => s.items);
            const dTotal = dItems.reduce((sum, i) => sum + i.totalPrice * multiplier, 0);
            const dPct   = grandTotal > 0 ? (dTotal / grandTotal) * 100 : 0;
            return (
              <div key={division.workType}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 5 }}>
                  <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, fontWeight: 500, color: 'var(--ink-soft)' }}>
                    {division.label}
                  </span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 600, color: 'var(--ink)', letterSpacing: '-0.01em' }}>
                    {fmt(dTotal)}{' '}
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--stone-soft)', letterSpacing: '0.03em', fontWeight: 400 }}>{Math.round(dPct)}%</span>
                  </span>
                </div>
                <div style={{ height: 4, borderRadius: 99, background: 'rgba(26,26,24,0.10)' }}>
                  <div style={{ width: `${dPct}%`, height: '100%', borderRadius: 99, background: 'linear-gradient(90deg, var(--clay) 0%, #c4562a 100%)', transition: 'width 0.6s ease' }} />
                </div>
              </div>
            );
          })}

        </div>

        {/* Coluna 3 — Card com gráfico, ancorado à direita */}
        <div style={{
          background: '#ffffff',
          borderRadius: 16,
          boxShadow: '0 2px 24px rgba(26,26,24,0.09)',
          padding: '16px 20px',
          display: 'flex', alignItems: 'center', gap: 16,
          justifySelf: 'end',
        }}>
          {/* Anéis concêntricos */}
          <svg width="116" height="116" viewBox="0 0 100 100" style={{ flexShrink: 0 }}>
            {chartRings.map(ring => {
              const circ = 2 * Math.PI * ring.r;
              const fill = ring.pct > 0 ? (ring.pct / 100) * circ : 0;
              return (
                <g key={ring.label}>
                  <circle cx="50" cy="50" r={ring.r} fill="none" stroke="rgba(26,26,24,0.07)" strokeWidth={ring.sw} />
                  {fill > 0 && (
                    <circle
                      cx="50" cy="50" r={ring.r}
                      fill="none" stroke={ring.color}
                      strokeWidth={ring.sw} strokeLinecap="round"
                      strokeDasharray={`${fill} ${circ - fill}`}
                      transform="rotate(-90 50 50)"
                    />
                  )}
                </g>
              );
            })}
            <text x="50" y="47" textAnchor="middle"
              style={{ fontFamily: 'var(--font-mono)', fontSize: 5, fill: 'var(--stone-soft)', letterSpacing: '0.1em' } as React.CSSProperties}>
              TOTAL
            </text>
            <text x="50" y="57" textAnchor="middle"
              style={{ fontFamily: 'var(--font-display)', fontSize: 9, fontWeight: 700, fill: 'var(--clay)', letterSpacing: '-0.03em' } as React.CSSProperties}>
              {fmtShort(grandTotal)}
            </text>
          </svg>

          {/* Legenda — uma linha por item */}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {chartRings.map((ring, i) => (
              <div key={ring.label} style={{
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '7px 0',
                borderBottom: i < chartRings.length - 1 ? '1px solid rgba(26,26,24,0.07)' : 'none',
              }}>
                <div style={{ width: 7, height: 7, borderRadius: 2, background: ring.color, flexShrink: 0 }} />
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.08em', flex: 1, whiteSpace: 'nowrap' }}>
                  {ring.label}
                </span>
                <span style={{ fontFamily: 'var(--font-display)', fontSize: 13, fontWeight: 700, color: 'var(--ink)', letterSpacing: '-0.02em', whiteSpace: 'nowrap' }}>
                  {fmt(ring.value)}
                </span>
                <span style={{
                  fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 600,
                  color: ring.color, background: `${ring.color}18`,
                  borderRadius: 4, padding: '1px 5px', whiteSpace: 'nowrap',
                }}>
                  {ring.pct}%
                </span>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* ── Cartões por divisão ──────────────────────────────────────────────── */}
      <div style={{ padding: '0 64px', display: 'flex', flexDirection: 'column', gap: 16 }}>

        {/* Botão adicionar divisão — acima do primeiro cartão, alinhado à esquerda */}
        {onAddDivision && divisions.length < 8 && (
          <button
            onClick={() => withAuth(() => onAddDivision(editedProject))}
            style={{
              display: 'flex', alignItems: 'center', gap: 12,
              background: 'none', border: 'none', cursor: 'pointer',
              padding: '6px 0', alignSelf: 'flex-start',
              fontFamily: 'var(--font-body)', fontSize: 18, fontWeight: 500,
              color: 'var(--stone)', transition: 'color 0.15s',
            }}
            onMouseEnter={e => (e.currentTarget.style.color = 'var(--ink)')}
            onMouseLeave={e => (e.currentTarget.style.color = 'var(--stone)')}
          >
            <svg width="21" height="21" viewBox="0 0 14 14" fill="none" style={{ flexShrink: 0 }}>
              <rect x="0.75" y="0.75" width="12.5" height="12.5" stroke="currentColor" strokeWidth="1.5" />
              <line x1="7" y1="3" x2="7" y2="11" stroke="var(--clay)" strokeWidth="1.5" />
              <line x1="3" y1="7" x2="11" y2="7" stroke="var(--clay)" strokeWidth="1.5" />
            </svg>
            Adicionar divisão
          </button>
        )}

        {divisions.map((division, di) => {
          const divItems    = division.budget.sections.flatMap(s => s.items);
          const divTotal    = divItems.reduce((sum, i) => sum + i.totalPrice * multiplier, 0);
          const bd          = division.budget.breakdown;
          const divMaterial = bd ? bd.material * multiplier : divItems.filter(i => i.category === 'material').reduce((sum, i) => sum + i.totalPrice * multiplier, 0);
          const divLabor    = bd ? bd.labor    * multiplier : divTotal - divMaterial;
          const divOverhead = bd ? bd.overhead * multiplier : 0;
          const isCollapsed = collapsed[division.workType] ?? false;

          return (
            <div key={division.workType} style={{
              background: '#ffffff',
              borderRadius: 16,
              boxShadow: '0 2px 24px rgba(26,26,24,0.07)',
              overflow: 'hidden',
            }}>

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
                    background: '#f5f0ea',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, color: 'var(--stone)' }}>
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
                      {fmt(divTotal)}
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
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid rgba(26,26,24,0.07)', background: '#faf8f5' }}>
                        <th style={{ ...thStyle, textAlign: 'left',   padding: '9px 12px 9px 28px', width: '44%' }}>Descrição</th>
                        <th style={{ ...thStyle, textAlign: 'center', padding: '9px 12px', width: '7%' }}>Unid.</th>
                        <th style={{ ...thStyle, textAlign: 'right',  padding: '9px 12px', width: '14%' }}>
                          <EditableColHeader>Quant.</EditableColHeader>
                        </th>
                        <th style={{ ...thStyle, textAlign: 'right',  padding: '9px 12px', width: '17%' }}>
                          <EditableColHeader>Preço un.</EditableColHeader>
                        </th>
                        <th style={{ ...thStyle, textAlign: 'right',  padding: '9px 28px 9px 12px', width: '18%' }}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {division.budget.sections.map((section, si) => (
                        <>
                          {/* Separador de secção */}
                          <tr key={`s-${si}`} style={{ borderTop: si > 0 ? '1px solid rgba(26,26,24,0.06)' : undefined }}>
                            <td colSpan={5} style={{ padding: '14px 28px 6px' }}>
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
                              <td style={{ padding: '11px 12px 11px 28px' }}>
                                <span style={{ fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--ink)', fontWeight: 400 }}>
                                  {item.name}
                                </span>
                              </td>

                              {/* Unidade */}
                              <td style={{ padding: '11px 12px', fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--stone-soft)', textAlign: 'center' }}>
                                {UNIT_LABEL[item.unit] ?? item.unit}
                              </td>

                              {/* Quantidade — editável */}
                              <td style={{ padding: '5px 8px' }}>
                                {item.editableFields.includes('quantity') ? (
                                  <CellInput
                                    value={item.quantity} min={0} step={0.01}
                                    onChange={v => updateItem(di, si, ii, { quantity: parseFloat(v) || 0 })}
                                  />
                                ) : (
                                  <span style={{ display: 'block', textAlign: 'right', padding: '5px 10px', fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--stone)' }}>
                                    {item.quantity % 1 === 0 ? item.quantity : item.quantity.toFixed(2)}
                                  </span>
                                )}
                              </td>

                              {/* Preço unitário */}
                              <td style={{ padding: '5px 8px' }}>
                                {item.editableFields.includes('unitPrice') ? (
                                  <CellInput
                                    value={parseFloat((item.unitPrice * multiplier).toFixed(2))} min={0} step={0.01}
                                    onChange={v => updateItem(di, si, ii, { unitPrice: (parseFloat(v) || 0) / multiplier })}
                                  />
                                ) : (
                                  <span style={{ display: 'block', textAlign: 'right', padding: '5px 10px', fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--stone)' }}>
                                    {fmt(item.unitPrice * multiplier)}
                                  </span>
                                )}
                              </td>

                              {/* Total da linha */}
                              <td style={{ padding: '11px 28px 11px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, color: 'var(--ink)', letterSpacing: '-0.01em' }}>
                                  {fmt(item.totalPrice * multiplier)}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </>
                      ))}
                    </tbody>
                  </table>

                  {/* ── Rodapé da divisão ─────────────────────────────────── */}
                  <div style={{
                    borderTop: '1px solid rgba(26,26,24,0.07)',
                    padding: '14px 28px',
                    background: '#faf8f5',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                  }}>
                    {/* Decomposição de custos */}
                    {(divMaterial > 0 || divLabor > 0 || divOverhead > 0) && (
                      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
                        {[
                          { label: 'Materiais',   value: divMaterial, color: '#5580A4' },
                          { label: 'Mão de obra', value: divLabor,    color: '#2E6B4F' },
                          ...(divOverhead > 0 ? [{ label: 'Indiretos', value: divOverhead, color: '#9B8B7A' }] : []),
                        ].map(c => (
                          <div key={c.label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ width: 6, height: 6, borderRadius: 1, background: c.color, flexShrink: 0 }} />
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--stone-soft)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                              {c.label}
                            </span>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 600, color: 'var(--stone)', letterSpacing: '-0.01em' }}>
                              {fmt(c.value)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginLeft: 'auto' }}>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                        Subtotal {division.label}
                      </span>
                      <span style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 700, color: 'var(--clay)', letterSpacing: '-0.035em' }}>
                        {fmt(divTotal)}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* ── Rodapé fixo ─────────────────────────────────────────────────────── */}
      <div style={{
        position: 'fixed', bottom: 0, left: 0, right: 0,
        background: 'rgba(255,255,255,0.92)',
        backdropFilter: 'blur(12px)',
        borderTop: '1px solid rgba(26,26,24,0.08)',
        display: 'flex', alignItems: 'center',
        padding: '0 64px', height: 64, zIndex: 10,
      }}>
        <div style={{ flex: 1, display: 'flex', alignItems: 'baseline', gap: 12 }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--stone)' }}>Total estimado</span>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 700, letterSpacing: '-0.04em', color: 'var(--ink)' }}>
            {fmt(grandTotal)}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          {onAddDivision && (
            <button
              className="btn btn-secondary"
              onClick={() => withAuth(() => onAddDivision(editedProject))}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <svg width="13" height="13" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 4v16m8-8H4" />
              </svg>
              Adicionar divisão
            </button>
          )}
          {/* Guardar — com popover de escolha quando é orçamento já guardado */}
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
                  Guardar
                </>
              )}
            </button>
          </div>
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
