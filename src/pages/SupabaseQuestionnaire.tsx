import { useEffect, useRef } from 'react';
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import { useSupabaseQuestionnaire } from '../hooks/useSupabaseQuestionnaire';
import QuestionRenderer from '../components/Questionnaire/QuestionRenderer';
import LiveBudgetPanel from '../components/Questionnaire/LiveBudgetPanel';
import LiveBudgetBar from '../components/Questionnaire/LiveBudgetBar';
import TapeProgress from '../components/Questionnaire/TapeProgress';
import { liveBudgetToProjectBudget } from '../utils/budgetConverter';
import { toDivisionsToSave, updateClientBudget } from '../services/clientBudgetService';
import { storedProjectName } from '../utils/projectName';
import { navigationProject } from '../utils/divisions';
import type { Region, Project } from '../types';
import { t } from '../i18n';

const COMPLETE_PAUSE_MS = 650;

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

  const { project, savedBudgetId: projectBudgetId } = navigationProject(location.state);
  const categoryLabel = (location.state as { categoryLabel?: string } | null)?.categoryLabel ?? labelProp;
  const savedBudgetId = preview || !project ? undefined : projectBudgetId;
  const region = (searchParams.get('region') as Region) ?? 'Norte';

  // Must be before any conditional returns — Rules of Hooks.
  // Persists across HMR resets (unlike a module-level variable).
  const maxCardHeightRef = useRef<number | null>(null);

  const {
    currentQuestion,
    answers,
    savedAnswer,
    budget,
    progress,
    themes,
    currentTheme,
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

    const divisionId = crypto.randomUUID();
    const updatedProject: Project = {
      name: project?.name,
      region,
      divisions: [
        ...(project?.divisions ?? []),
        {
          id: divisionId,
          workType: questionPrefix ?? 'sala',
          label: categoryLabel,
          budget: liveBudgetToProjectBudget(budget),
          answers,
        },
      ],
      targetBudget: project?.targetBudget,
    };

    (async () => {
      const pause = new Promise(resolve => setTimeout(resolve, COMPLETE_PAUSE_MS));
      // Se a obra já tinha sido guardada, a divisão nova é gravada automaticamente
      // — o utilizador não precisa de voltar a clicar em "Guardar". Se falhar, a obra
      // abre com a divisão por guardar.
      let unsavedDivisionId: string | undefined;
      if (savedBudgetId) {
        try {
          await updateClientBudget(
            savedBudgetId,
            storedProjectName(updatedProject),
            toDivisionsToSave(updatedProject.divisions),
            updatedProject.targetBudget ?? null,
          );
        } catch (e) {
          console.error('Falha ao guardar automaticamente a nova divisão:', e);
          unsavedDivisionId = divisionId;
        }
      }
      await pause;
      navigate(preview ? '/admin/preview/orcamento' : '/orcamento/obra', { replace: true, state: { project: updatedProject, savedBudgetId, unsavedDivisionId } });
    })();
  }, [isComplete]);

  // ── Loading ─────────────────────────────────────────────────────────────────
  if (isLoading) {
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
        <span className="q-label">{t('A carregar…')}</span>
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
          {t('Não foi possível carregar o questionário.')}
        </p>
        <button className="btn btn-primary" onClick={() => window.location.reload()}>
          {t('Tentar novamente')}
        </button>
      </div>
    );
  }

  // ── In progress ─────────────────────────────────────────────────────────────
  return (
    <div className="q-layout">

      {/* ── Esquerda: progresso + pergunta ── */}
      <div className="q-panel-left" inert={isComplete}>

        <div className="q-stage">
          {currentQuestion && <TapeProgress themes={themes} current={currentTheme} percent={progress} />}

          {currentQuestion ? (
            <QuestionRenderer
              key={currentQuestion.id}
              question={currentQuestion}
              savedAnswer={savedAnswer}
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
