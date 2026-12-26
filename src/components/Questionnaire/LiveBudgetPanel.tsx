import { Fragment, useRef, useEffect, useState } from 'react';
import type { LiveBudget } from '../../types/questionnaire';

interface Props {
  budget: LiveBudget;
}

const fmt = (n: number) =>
  n.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

// Animates from the previous value to the new one, stock-ticker style.
// Each instance is independent. A hidden ghost span reserves the final value's width
// upfront so the surrounding layout never shifts during the count animation.
export function AnimatedNumber({
  value,
  style,
  align = 'end',
}: {
  value: number;
  style?: React.CSSProperties;
  align?: 'start' | 'end';
}) {
  const [displayed, setDisplayed] = useState(value);
  const s = useRef({ from: value, to: value, displayed: value, startTime: 0, raf: 0 });

  useEffect(() => {
    if (value === s.current.to) return;
    s.current.from = s.current.displayed;
    s.current.to = value;
    s.current.startTime = 0;
    cancelAnimationFrame(s.current.raf);

    s.current.raf = requestAnimationFrame(function step(t) {
      if (!s.current.startTime) s.current.startTime = t;
      const p = Math.min((t - s.current.startTime) / 480, 1);
      const eased = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
      s.current.displayed = Math.round(s.current.from + (s.current.to - s.current.from) * eased);
      setDisplayed(s.current.displayed);
      if (p < 1) s.current.raf = requestAnimationFrame(step);
    });

    return () => cancelAnimationFrame(s.current.raf);
  }, [value]);

  return (
    <span style={{ ...style, display: 'inline-grid' }}>
      {/* ghost: invisible, holds the final value's width so layout never reflows */}
      <span style={{ visibility: 'hidden', gridArea: '1/1', pointerEvents: 'none', userSelect: 'none' }}>
        {fmt(value)}
      </span>
      {/* animated number sits in the same grid cell, aligned to the same edge */}
      <span style={{ gridArea: '1/1', justifySelf: align }}>
        {fmt(displayed)}
      </span>
    </span>
  );
}

const IconMaterial = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/>
    <path d="m3.3 7 8.7 5 8.7-5"/>
    <path d="M12 22V12"/>
  </svg>
);

const IconLabor = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
  </svg>
);

const IconOverhead = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z"/>
    <path d="M8 8h8"/>
    <path d="M8 12h8"/>
    <path d="M8 16h5"/>
  </svg>
);

export default function LiveBudgetPanel({ budget }: Props) {
  const hasItems = budget.categories.length > 0;

  const breakdown = [
    { label: 'Materiais',        value: budget.totals.material,  Icon: IconMaterial },
    { label: 'Mão de Obra',      value: budget.totals.labor,     Icon: IconLabor    },
    { label: 'Custos Indiretos', value: budget.totals.overhead,  Icon: IconOverhead },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>

      {/* Nota — o orçamento é ajustável no final */}
      <div className="q-tip-card" style={{ marginBottom: 'var(--space-6)', flexShrink: 0 }}>
        <div className="q-tip-card__inner">
          <svg className="q-tip-card__icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <div className="q-tip-card__body">
            <span className="q-tip-card__label">Nota</span>
            <p className="q-tip-card__text" style={{ fontWeight: 700, textAlign: 'justify' }}>
              No final do questionário pode ajustar qualquer valor que pretenda, que já tenha informação ou que necessite de maior detalhe.
            </p>
          </div>
        </div>
      </div>

      {/* Cabeçalho */}
      <div style={{ marginBottom: 'var(--space-6)', flexShrink: 0 }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 'var(--space-2)',
          marginBottom: 'var(--space-4)',
        }}>
          <span className="q-label">Estimativa</span>
          {hasItems && <span className="q-live-dot" />}
        </div>

        {/* Total + breakdown lado a lado */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)', flexWrap: 'wrap' }}>

          {/* Total */}
          <div style={{
            fontFamily: 'var(--font-display)',
            fontSize: 38,
            fontWeight: 600,
            letterSpacing: '-0.03em',
            lineHeight: 1,
            color: hasItems ? 'var(--clay)' : 'var(--sand-line)',
            transition: 'color 0.3s ease',
          }}>
            {hasItems ? <AnimatedNumber value={budget.totals.grand} align="start" /> : '—'}
          </div>

          {/* Divisor + breakdown */}
          {hasItems && (
            <>
              <div style={{
                width: 1, alignSelf: 'stretch', minHeight: 44,
                background: 'var(--sand-line)', flexShrink: 0,
              }} />

              <div style={{ display: 'grid', gridTemplateColumns: '13px 1fr auto', alignItems: 'center', gap: '6px var(--space-3)', rowGap: 'var(--space-2)' }}>
                {breakdown.map(({ label, value, Icon }) => (
                  <Fragment key={label}>
                    <span style={{ color: 'var(--stone)', display: 'flex', alignItems: 'center' }}>
                      <Icon />
                    </span>
                    <span style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 12,
                      letterSpacing: '0.04em',
                      color: 'var(--stone)',
                      whiteSpace: 'nowrap',
                    }}>
                      {label}
                    </span>
                    <AnimatedNumber
                      value={value}
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontSize: 17,
                        fontWeight: 600,
                        letterSpacing: '-0.03em',
                        lineHeight: 1,
                        color: 'var(--ink)',
                        textAlign: 'right',
                      }}
                    />
                  </Fragment>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <hr className="q-hair" style={{ marginBottom: 'var(--space-6)', flexShrink: 0 }} />

      {/* Estado vazio */}
      {!hasItems && (
        <div style={{
          flex: 1,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexDirection: 'column', gap: 'var(--space-5)',
        }}>
          <svg
            width="52" height="52" viewBox="0 0 52 52"
            fill="none" stroke="currentColor" strokeWidth="1"
            style={{ color: 'var(--sand-line)' }}
          >
            <rect x="3" y="3" width="46" height="46" />
            <line x1="26" y1="3" x2="26" y2="49" />
            <line x1="3" y1="26" x2="49" y2="26" />
            <line x1="3" y1="3" x2="13" y2="13" strokeDasharray="2 3" />
            <line x1="49" y1="49" x2="39" y2="39" strokeDasharray="2 3" />
          </svg>
          <div style={{ textAlign: 'center' }}>
            <p style={{
              fontFamily: 'var(--font-mono)', fontSize: 10,
              letterSpacing: '0.14em', textTransform: 'uppercase',
              color: 'var(--stone)', marginBottom: 'var(--space-2)',
            }}>
              Em processamento
            </p>
            <p style={{
              fontFamily: 'var(--font-body)', fontSize: 14,
              color: 'var(--stone-soft)', lineHeight: 1.55,
            }}>
              O orçamento surge<br />à medida que respondes
            </p>
          </div>
        </div>
      )}

      {/* Categorias + itens */}
      {hasItems && (
        <div style={{
          flex: 1, overflowY: 'auto',
          display: 'flex', flexDirection: 'column', gap: 'var(--space-6)',
        }}>
          {budget.categories.map(cat => (
            <div key={cat.name}>
              {/* Cabeçalho de categoria */}
              <div className="q-budget-cat">
                <span style={{
                  fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 400,
                  textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--stone)',
                }}>
                  {cat.name}
                </span>
                <span style={{
                  fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700,
                  color: 'var(--ink)', letterSpacing: '-0.01em',
                }}>
                  {fmt(cat.subtotal)}
                </span>
              </div>

              {/* Itens de linha */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                {cat.items.map(item => {
                  const costParts = [
                    { Icon: IconMaterial, value: item.materialCost },
                    { Icon: IconLabor,    value: item.laborCost    },
                    { Icon: IconOverhead, value: item.overheadCost },
                  ].filter(p => p.value > 0);

                  return (
                    <div key={item.optionId} className="q-budget-item">
                      <div style={{ flex: 1 }}>
                        <div style={{
                          fontFamily: 'var(--font-body)', fontSize: 14,
                          fontWeight: 500, color: 'var(--ink-soft)', lineHeight: 1.3,
                        }}>
                          {item.description}
                        </div>
                        <div style={{
                          fontFamily: 'var(--font-mono)', fontSize: 10,
                          color: 'var(--stone)', marginTop: 4, letterSpacing: '0.02em',
                        }}>
                          {item.quantity % 1 === 0 ? item.quantity : item.quantity.toFixed(1)} un ×{' '}
                          {fmt((item.materialCost + item.laborCost + item.overheadCost) / item.quantity)}
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
                        <span style={{
                          fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700,
                          color: 'var(--ink)', whiteSpace: 'nowrap', letterSpacing: '-0.01em',
                        }}>
                          {fmt(item.totalCost)}
                        </span>
                        {costParts.length > 0 && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                            {costParts.map(({ Icon, value }, i) => (
                              <span key={i} className="q-cost-chip">
                                <Icon />
                                {fmt(value)}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}
