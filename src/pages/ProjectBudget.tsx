import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import type { Project, Region } from '../types';
import ConsolidatedBudgetView from '../components/Budget/ConsolidatedBudgetView';
import { fetchBudgetWithDivisions, freezeDivision } from '../services/clientBudgetService';
import { fetchQuestionnaire } from '../services/questionnaireService';
import { buildBudget, answersToHistory } from '../hooks/useSupabaseQuestionnaire';
import { liveBudgetToProjectBudget } from '../utils/budgetConverter';
import { applyOverrides } from '../utils/budgetOverrides';
import { customProjectName } from '../utils/projectName';
import { navigationProject } from '../utils/divisions';
import { t } from '../i18n';

// ── Hook: load and reconstruct a saved budget from Supabase ──────────────────

function useLoadedBudget(savedBudgetId: string) {
  const [project, setProject] = useState<Project | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const saved = await fetchBudgetWithDivisions(savedBudgetId);
        if (!saved) { setError(t('Orçamento não encontrado.')); return; }

        const divisionData = saved.client_budget_divisions ?? [];
        const divisions = await Promise.all(
          divisionData
            .filter(d => d.divisions?.prefix)
            .map(async d => {
              const prefix = d.divisions!.prefix!;
              const answers = d.answers as Record<string, string | number>;
              const overrides = d.overrides ?? {};
              if (d.snapshot) return { id: d.id, workType: prefix, ...d.snapshot, answers, overrides };

              const questions = await fetchQuestionnaire(prefix);
              const live = buildBudget(questions, answersToHistory(answers));
              const snapshot = {
                label: d.divisions!.label,
                budget: applyOverrides(liveBudgetToProjectBudget(live), overrides),
              };
              await freezeDivision(d.id, snapshot);
              return { id: d.id, workType: prefix, ...snapshot, answers, overrides };
            }),
        );

        if (!cancelled) {
          setProject({
            name: customProjectName(saved.name, divisions),
            region: (saved.region as Region) ?? 'Norte',
            divisions,
            targetBudget: saved.target_budget,
          });
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : t('Erro ao carregar orçamento.'));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, [savedBudgetId]);

  return { project, isLoading, error };
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function ProjectBudget() {
  const { state } = useLocation();
  const navigate = useNavigate();

  const { project: projectFromState, savedBudgetId } = navigationProject(state);
  const unsavedDivisionId = (state as { unsavedDivisionId?: string } | null)?.unsavedDivisionId;

  // Case 1: project already in state (coming from questionnaire)
  if (projectFromState && projectFromState.divisions.length > 0) {
    return (
      <ConsolidatedBudgetView
        key={savedBudgetId ?? 'new'}
        project={projectFromState}
        savedBudgetId={savedBudgetId}
        unsavedDivisionId={unsavedDivisionId}
        onBack={(edited, sbid) => navigate('/', { state: { project: edited, savedBudgetId: sbid } })}
        onAddDivision={(edited, sbid) => navigate('/', { state: { project: edited, savedBudgetId: sbid } })}
        onSaved={(saved, sbid) => navigate('/orcamento/obra', { replace: true, state: { project: saved, savedBudgetId: sbid } })}
      />
    );
  }

  // Case 2: load from Supabase by savedBudgetId
  if (savedBudgetId) {
    return <LoadedBudgetView key={savedBudgetId} savedBudgetId={savedBudgetId} />;
  }

  return <NoProject />;
}

function NoProject() {
  const { isAuthenticated, isInitializing } = useAuth();
  if (isInitializing) return null;
  return <Navigate to={isAuthenticated ? '/area-cliente' : '/'} replace />;
}

function LoadedBudgetView({ savedBudgetId }: { savedBudgetId: string }) {
  const navigate = useNavigate();
  const { project, isLoading, error } = useLoadedBudget(savedBudgetId);

  if (isLoading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 'calc(100vh - 64px)' }}>
        <p style={{ color: 'var(--color-text-muted)', fontSize: 15 }}>{t('A carregar orçamento…')}</p>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 'calc(100vh - 64px)', gap: 16 }}>
        <p style={{ color: 'var(--color-text-secondary)', fontSize: 15 }}>{error ?? t('Orçamento não encontrado.')}</p>
        <button className="btn btn-primary" onClick={() => navigate('/')}>{t('Voltar ao início')}</button>
      </div>
    );
  }

  return (
    <ConsolidatedBudgetView
      project={project}
      savedBudgetId={savedBudgetId}
      onBack={(edited, sbid) => navigate('/', { state: { project: edited, savedBudgetId: sbid } })}
      onAddDivision={(edited, sbid) => navigate('/', { state: { project: edited, savedBudgetId: sbid } })}
      onSaved={(saved, sbid) => {
        if (sbid !== savedBudgetId) navigate('/orcamento/obra', { replace: true, state: { project: saved, savedBudgetId: sbid } });
      }}
    />
  );
}
