import { useEffect, useRef } from 'react';
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import { useSupabaseQuestionnaire } from '../hooks/useSupabaseQuestionnaire';
import QuestionRenderer from '../components/Questionnaire/QuestionRenderer';
import LiveBudgetPanel from '../components/Questionnaire/LiveBudgetPanel';
import LiveBudgetBar from '../components/Questionnaire/LiveBudgetBar';
import ProgressBar from '../components/ProgressBar';
import { liveBudgetToProjectBudget } from '../utils/budgetConverter';
import { toDivisionsToSave, updateClientBudget } from '../services/clientBudgetService';
import { projectName } from '../utils/projectName';
import type { Region, Project } from '../types';

interface Props {
  questionPrefix?: string;
  categoryLabel?: string;
  preview?: boolean;
}

export default function SupabaseQuestionnaire({
  questionPrefix,
  categoryLabel: labelProp = 'Questionário',
  preview = false,
}: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const locationState = location.state as { project?: Project; categoryLabel?: string; savedBudgetId?: string } | null;
  const project = locationState?.project ?? null;
  const categoryLabel = locationState?.categoryLabel ?? labelProp;
  const savedBudgetId = preview ? undefined : locationState?.savedBudgetId;
  const region = (searchParams.get('region') as Region) ?? 'Norte';

  // Must be before any conditional returns — Rules of Hooks.
  // Persists across HMR resets (unlike a module-level variable).
  const maxCardHeightRef = useRef<number | null>(null);

  const {
    currentQuestion,
    answers,
    budget,
    progress,
    isLoading,
    isComplete,
    error,
    canGoBack,
    answerWithOption,
    answerMulti,
    answerNumeric,
    answerText,
    answerCounter,
    goBack,
  } = useSupabaseQuestionnaire(questionPrefix, preview ? 'draft' : 'live');

  // Once the questionnaire is complete, hand off to the dedicated /orcamento/obra
  // route instead of rendering the dashboard inline. That route rebuilds the
  // consolidated view from navigation state, so it survives the PDF preview's
  // back button — staying on this page's URL would lose all answers on remount.
  useEffect(() => {
    if (!isComplete) return;

    const updatedProject: Project = {
      name: project?.name,
      region,
      divisions: [
        ...(project?.divisions ?? []),
        {
          workType: questionPrefix ?? 'sala',
          label: categoryLabel,
          budget: liveBudgetToProjectBudget(budget),
          answers,
        },
      ],
      targetBudget: project?.targetBudget,
    };

    (async () => {
      // Se a obra já tinha sido guardada, a divisão nova é gravada automaticamente
      // — o utilizador não precisa de voltar a clicar em "Guardar".
      if (savedBudgetId) {
        try {
          await updateClientBudget(
            savedBudgetId,
            projectName(updatedProject),
            toDivisionsToSave(updatedProject.divisions),
            updatedProject.targetBudget ?? null,
          );
        } catch (e) {
          console.error('Falha ao guardar automaticamente a nova divisão:', e);
        }
      }
      navigate(preview ? '/admin/preview/orcamento' : '/orcamento/obra', { replace: true, state: { project: updatedProject, savedBudgetId } });
    })();
  }, [isComplete]);

  // ── Loading ─────────────────────────────────────────────────────────────────
  if (isLoading || isComplete) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        height: 'calc(100vh - 70px)', flexDirection: 'column', gap: 'var(--space-3)',
      }}>
        <div style={{
          width: 32, height: 32,
          border: '1.5px solid var(--line-2)',
          borderTop: '1.5px solid var(--clay)',
          borderRadius: '50%',
          animation: 'btn-spin 0.8s linear infinite',
        }} />
        <span className="q-label">A carregar…</span>
      </div>
    );
  }

  // ── Error ───────────────────────────────────────────────────────────────────
  if (error) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        height: 'calc(100vh - 70px)', flexDirection: 'column', gap: 'var(--space-5)',
      }}>
        <p style={{ fontFamily: 'var(--font-body)', fontSize: 15, color: 'var(--stone)', maxWidth: 360, textAlign: 'center' }}>
          Não foi possível carregar o questionário.
        </p>
        <button className="btn btn-primary btn--sm" onClick={() => window.location.reload()}>
          Tentar novamente
        </button>
      </div>
    );
  }

  // ── In progress ─────────────────────────────────────────────────────────────
  return (
    <div className="q-layout">

      {/* ── Esquerda: progresso + pergunta ── */}
      <div className="q-panel-left">

        {/* Cabeçalho */}
        <div style={{ marginBottom: 'var(--space-12)', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', marginBottom: 'var(--space-2)' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--stone)', letterSpacing: '0.06em' }}>
              {progress}%
            </span>
          </div>
          <ProgressBar progress={progress} />
        </div>

        {/* Pergunta */}
        <div style={{ flex: 1 }}>
          {currentQuestion ? (
            <QuestionRenderer
              key={currentQuestion.id}
              question={currentQuestion}
              savedAnswer={answers[currentQuestion.index]}
              categoryLabel={categoryLabel}
              minCardHeight={maxCardHeightRef.current}
              onCardMeasured={(h) => { if (h > (maxCardHeightRef.current ?? 0)) maxCardHeightRef.current = h; }}
              onAnswerWithOption={answerWithOption}
              onAnswerMulti={answerMulti}
              onAnswerNumeric={answerNumeric}
              onAnswerText={answerText}
              onAnswerCounter={answerCounter}
              onBack={goBack}
              canGoBack={canGoBack}
            />
          ) : null}
        </div>
      </div>

      {/* ── Direita: orçamento ao vivo ── */}
      <div className="q-panel-right">
        <LiveBudgetPanel budget={budget} />
      </div>

      <LiveBudgetBar budget={budget} />

    </div>
  );
}
