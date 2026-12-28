import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  fetchClientBudgets,
  deleteClientBudget,
  type ClientBudgetSummary,
} from '../services/clientBudgetService';
import { useNotifications } from '../hooks/useNotifications';
import FloorPlan from '../components/FloorPlan';
import { dateLocale, t } from '../i18n';
import { customProjectName, projectName } from '../utils/projectName';
import { divisionNames } from '../utils/divisions';

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(dateLocale(), {
    day: '2-digit', month: 'short', year: 'numeric',
  });
}

const eur = (n: number) =>
  new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);

const MAX_PLANS = 3;

interface CardProps {
  newProposals: number;
  budget: ClientBudgetSummary;
  onOpen: () => void;
  onDelete: () => void;
}

function BudgetCard({ budget, newProposals, onOpen, onDelete }: CardProps) {
  const [confirming, setConfirming] = useState(false);
  const { divisions, total } = budget;
  const name = projectName({ name: customProjectName(budget.name, divisions), divisions });
  const hidden = divisions.length - MAX_PLANS;

  return (
    <article className="ca-card">
      <div className="ca-card__plans">
        {divisions.slice(0, MAX_PLANS).map((d, i) => (
          <FloorPlan key={i} type={d.icon} className="ca-card__plan" />
        ))}
        {hidden > 0 && <span className="ca-card__more">+{hidden}</span>}
      </div>

      <h2 className="ca-card__name">
        <button type="button" onClick={onOpen}>{name}</button>
        {newProposals > 0 && <span className="q-new">{newProposals === 1 ? t('1 proposta nova') : t('{{n}} propostas novas', { n: newProposals })}</span>}
      </h2>
      <p className="ca-card__divisions">{divisionNames(divisions).join(' · ')}</p>

      <div className="ca-card__foot">
        {total !== null
          ? <strong className="ca-card__total">{eur(total)}</strong>
          : <span className="ca-card__pending">{t('Abra para ver o valor')}</span>}
        <time className="ca-card__date" dateTime={budget.updated_at}>{formatDate(budget.updated_at)}</time>
      </div>

      {confirming ? (
        <div className="ca-card__confirm">
          <span>{t('Eliminar?')}</span>
          <button type="button" className="btn btn--sm ca-card__yes" onClick={onDelete}>{t('Sim')}</button>
          <button type="button" className="btn btn-ghost btn--sm" autoFocus onClick={() => setConfirming(false)}>{t('Não')}</button>
        </div>
      ) : (
        <button
          type="button"
          className="ca-card__delete"
          aria-label={`${t('Eliminar')} ${name}`}
          title={t('Eliminar')}
          onClick={() => setConfirming(true)}
        >
          <svg width="15" height="15" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
            <path d="M10 11v6M14 11v6" /><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
          </svg>
        </button>
      )}
    </article>
  );
}

// ─── Página ───────────────────────────────────────────────────────────────────

export default function ClientArea() {
  const navigate = useNavigate();
  const { notifications } = useNotifications();
  const [budgets, setBudgets] = useState<ClientBudgetSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchClientBudgets()
      .then(setBudgets)
      .catch(e => setError(e instanceof Error ? e.message : t('Erro ao carregar')))
      .finally(() => setIsLoading(false));
  }, []);

  const handleDelete = async (id: string) => {
    await deleteClientBudget(id);
    setBudgets(prev => prev.filter(b => b.id !== id));
  };

  const handleOpen = (budget: ClientBudgetSummary) => {
    navigate('/orcamento/obra', { state: { savedBudgetId: budget.id } });
  };

  if (isLoading) {
    return (
      <main style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 'calc(100vh - 64px)' }}>
        <p style={{ color: 'var(--color-text-muted)', fontSize: 15 }}>{t('A carregar orçamentos…')}</p>
      </main>
    );
  }

  if (error) {
    return (
      <main style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 'calc(100vh - 64px)' }}>
        <p style={{ color: 'var(--color-text-secondary)', fontSize: 15 }}>{error}</p>
      </main>
    );
  }

  if (budgets.length === 0) {
    return (
      <main className="ca-empty q-grid-bg">
        <div className="ca-empty__box">
          <span className="q-tick" style={{ top: -7, left: -7 }} />
          <span className="q-tick" style={{ top: -7, right: -7 }} />
          <span className="q-tick" style={{ bottom: -7, left: -7 }} />
          <span className="q-tick" style={{ bottom: -7, right: -7 }} />
          <span className="q-label">{t('Os meus orçamentos')}</span>
          <h1>{t('Ainda sem orçamentos guardados')}</h1>
          <p>{t('Crie o seu primeiro orçamento e guarde-o para consultar mais tarde.')}</p>
          <button type="button" onClick={() => navigate('/')} className="q-btn">
            {t('Criar orçamento')} <span className="q-btn__arrow">→</span>
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="ca-page">
      <div className="ca-head">
        <div>
          <h1>{t('Os meus orçamentos')}</h1>
          <p className="q-label">
            {budgets.length} {budgets.length === 1 ? t('orçamento guardado') : t('orçamentos guardados')}
          </p>
        </div>
        <button type="button" onClick={() => navigate('/')} className="q-btn">
          {t('Novo orçamento')} <span className="q-btn__arrow">→</span>
        </button>
      </div>

      <div className="ca-grid">
        {budgets.map(budget => (
          <BudgetCard
            key={budget.id}
            budget={budget}
            newProposals={notifications.filter(n => n.kind === 'response' && !n.is_read && n.budget_id === budget.id).length}
            onOpen={() => handleOpen(budget)}
            onDelete={() => handleDelete(budget.id)}
          />
        ))}
      </div>
    </main>
  );
}
