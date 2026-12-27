import { Fragment, useRef, useEffect, useState } from 'react';
import type { LiveBudget } from '../../types/questionnaire';
import { unitLabel } from '../../utils/units';
import { t, tc } from '../../i18n';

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
    { kind: 'material', label: t('Materiais'),        value: budget.totals.material,  Icon: IconMaterial },
    { kind: 'labor',    label: t('Mão de obra'),      value: budget.totals.labor,     Icon: IconLabor    },
    { kind: 'overhead', label: t('Custos Indiretos'), value: budget.totals.overhead,  Icon: IconOverhead },
  ];

  return (
    <div className="lb">
      <div className="lb__label">
        {t('Estimativa')}
        {hasItems && <span className="q-live-dot" />}
      </div>

      <div className="lb__totals">
        <div className={`lb__total${hasItems ? '' : ' is-empty'}`}>
          {hasItems ? <AnimatedNumber value={budget.totals.grand} align="start" /> : '—'}
        </div>
        {hasItems && (
          <div className="lb__split">
            {breakdown.map(({ kind, label, value, Icon }) => (
              <Fragment key={kind}>
                <span className={`lb__icon lb__icon--${kind}`}><Icon /></span>
                <span>{label}</span>
                <AnimatedNumber value={value} />
              </Fragment>
            ))}
          </div>
        )}
      </div>

      <p className="lb__note">
        {t('No final do questionário pode ajustar qualquer valor que pretenda, que já tenha informação ou que necessite de maior detalhe.')}
      </p>

      {!hasItems && (
        <div className="lb__empty">
          <svg width="52" height="52" viewBox="0 0 52 52" fill="none" stroke="currentColor" strokeWidth="1">
            <rect x="3" y="3" width="46" height="46" />
            <line x1="26" y1="3" x2="26" y2="49" />
            <line x1="3" y1="26" x2="49" y2="26" />
            <line x1="3" y1="3" x2="13" y2="13" strokeDasharray="2 3" />
            <line x1="49" y1="49" x2="39" y2="39" strokeDasharray="2 3" />
          </svg>
          <strong>{t('Ainda sem valores')}</strong>
          <p>{t('O orçamento surge')}<br />{t('à medida que responde')}</p>
        </div>
      )}

      {hasItems && (
        <div className="lb__list">
          {budget.categories.map(cat => (
            <section key={cat.name} className="lb__card">
              <header>
                <span>{tc(cat.name)}</span>
                <span>{fmt(cat.subtotal)}</span>
              </header>

              {cat.items.map(item => {
                const costParts = [
                  { kind: 'material', Icon: IconMaterial, value: item.materialCost },
                  { kind: 'labor',    Icon: IconLabor,    value: item.laborCost    },
                  { kind: 'overhead', Icon: IconOverhead, value: item.overheadCost },
                ].filter(p => p.value > 0);

                return (
                  <div key={item.optionId} className="lb__item">
                    <div className="lb__desc">
                      <span>{tc(item.description)}</span>
                      <small>
                        {item.quantity % 1 === 0 ? item.quantity : item.quantity.toFixed(1)} {unitLabel(item.unit ?? 'vb')} ×{' '}
                        {fmt((item.materialCost + item.laborCost + item.overheadCost) / item.quantity)}
                      </small>
                    </div>
                    <div className="lb__cost">
                      <strong>{fmt(item.totalCost)}</strong>
                      {costParts.length > 0 && (
                        <div>
                          {costParts.map(({ kind, Icon, value }) => (
                            <span key={kind}>
                              <span className={`lb__icon lb__icon--${kind}`}><Icon /></span>
                              {fmt(value)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
