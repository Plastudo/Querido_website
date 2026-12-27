import { useEffect, useState } from 'react';
import type { LiveBudget } from '../../types/questionnaire';
import LiveBudgetPanel, { AnimatedNumber } from './LiveBudgetPanel';
import { t } from '../../i18n';

export default function LiveBudgetBar({ budget }: { budget: LiveBudget }) {
  const [isOpen, setIsOpen] = useState(false);
  const hasItems = budget.categories.length > 0;
  const showSheet = isOpen && hasItems;

  useEffect(() => {
    if (!showSheet) return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsOpen(false); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [showSheet]);

  return (
    <div className="live-bar">
      {showSheet && (
        <>
          <div className="live-bar__backdrop" onClick={() => setIsOpen(false)} />
          <div className="live-bar__sheet" id="live-budget-sheet" role="region" aria-label={t('Detalhe da estimativa')}>
            <LiveBudgetPanel budget={budget} />
          </div>
        </>
      )}

      <button
        type="button"
        className="live-bar__toggle"
        onClick={() => setIsOpen(v => !v)}
        disabled={!hasItems}
        aria-expanded={showSheet}
        aria-controls="live-budget-sheet"
      >
        {hasItems ? (
          <>
            <span>
              <span className="q-label" style={{ display: 'block' }}>{t('Estimativa')}</span>
              <span className="live-bar__total"><AnimatedNumber value={budget.totals.grand} align="start" /></span>
            </span>
            <span className="live-bar__action">
              {showSheet ? t('Fechar') : t('Ver detalhe')}
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 15l7-7 7 7" />
              </svg>
            </span>
          </>
        ) : (
          <span className="live-bar__empty">{t('O orçamento surge à medida que responde')}</span>
        )}
      </button>
    </div>
  );
}
