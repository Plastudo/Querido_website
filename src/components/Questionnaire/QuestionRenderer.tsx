import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import type { QuestionWithOptions, OptionWithDetails } from '../../types/questionnaire';

interface Props {
  question: QuestionWithOptions;
  savedAnswer: string | number | undefined;
  categoryLabel: string;
  minCardHeight: number | null;
  onCardMeasured: (h: number) => void;
  onAnswerWithOption: (option: OptionWithDetails) => void;
  onAnswerNumeric: (value: number) => void;
  onAnswerText: (value: string) => void;
  onBack: () => void;
  canGoBack: boolean;
}

export default function QuestionRenderer({
  question,
  savedAnswer,
  categoryLabel,
  minCardHeight,
  onCardMeasured,
  onAnswerWithOption,
  onAnswerNumeric,
  onAnswerText,
  onBack,
  canGoBack,
}: Props) {
  const [numericValue, setNumericValue] = useState('');
  const [textValue, setTextValue] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (cardRef.current) {
      onCardMeasured(cardRef.current.offsetHeight);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Snaps the card right and top edges to the nearest 48px grid line
  useEffect(() => {
    const GRID = 48;
    const el = containerRef.current;
    if (!el) return;

    const snap = () => {
      const rightRemainder = el.clientWidth % GRID;
      el.style.setProperty('--snap-right', `${rightRemainder}px`);

      const card = el.querySelector('.q-question-card') as HTMLElement | null;
      const panel = el.closest('.q-panel-left') as HTMLElement | null;
      if (card && panel) {
        const cardY = card.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop;
        const topRemainder = cardY % GRID;
        el.style.setProperty('--snap-top', topRemainder > 0 ? `${GRID - topRemainder}px` : '0px');
      }
    };

    const ro = new ResizeObserver(snap);
    ro.observe(el);
    snap();
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setNumericValue(
      question.type === 'numeric' && savedAnswer !== undefined ? String(savedAnswer) : '',
    );
    setTextValue(
      question.type === 'text' && savedAnswer !== undefined ? String(savedAnswer) : '',
    );
  }, [question.id, savedAnswer, question.type]);

  // Atalhos de teclado A/B/C para opções de escolha
  useEffect(() => {
    if (question.type !== 'boolean' && question.type !== 'choice') return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const idx = e.key.toLowerCase().charCodeAt(0) - 97;
      if (idx >= 0 && idx < question.options.length) {
        onAnswerWithOption(question.options[idx]);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [question.id, question.type, question.options, onAnswerWithOption]);

  const handleNumericSubmit = () => {
    const n = parseFloat(numericValue);
    if (!Number.isFinite(n) || n <= 0) return;
    onAnswerNumeric(n);
  };

  const handleTextSubmit = () => {
    if (!textValue.trim()) return;
    onAnswerText(textValue.trim());
  };

  const isNumericValid = () => {
    const n = parseFloat(numericValue);
    return Number.isFinite(n) && n > 0;
  };

  // ── Botão de opção ────────────────────────────────────────────────────────────
  const OptionButton = ({ option }: { option: OptionWithDetails }) => {
    const isSelected = savedAnswer === option.value;
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => onAnswerWithOption(option)}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') onAnswerWithOption(option); }}
        className={`q-option${isSelected ? ' is-selected' : ''}`}
      >
        <span className="q-option__key" />
        <span className="q-option__label">{option.label}</span>
      </div>
    );
  };

  const needsExplicitSubmit = question.type === 'numeric' || question.type === 'text';

  return (
    <div ref={containerRef} className="q-question-in" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>

      {/* Card branco com cruzes nos cantos */}
      <div
        ref={cardRef}
        className="q-question-card"
        style={{
          marginRight: 'var(--snap-right, 0px)',
          marginTop: 'var(--snap-top, 0px)',
          ...(minCardHeight !== null ? { minHeight: minCardHeight } : {}),
        }}
      >
        <span className="q-tick" aria-hidden="true" />
        <span className="q-tick" aria-hidden="true" />
        <span className="q-tick" aria-hidden="true" />
        <span className="q-tick" aria-hidden="true" />

        {/* Identificação da divisão — canto superior direito */}
        <div style={{
          position: 'absolute',
          top: 14,
          right: 18,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}>
          <span style={{
            display: 'block', width: 5, height: 5, borderRadius: '50%',
            background: 'var(--clay)', flexShrink: 0,
          }} />
          <span className="q-label" style={{ color: 'var(--stone)' }}>{categoryLabel}</span>
        </div>

        {/* Texto da pergunta */}
        <h2 style={{
          fontFamily: 'var(--font-display)',
          fontSize: 'clamp(22px, 2.6vw, 32px)',
          fontWeight: 600,
          letterSpacing: '-0.025em',
          lineHeight: 1.15,
          color: 'var(--ink)',
          marginBottom: question.help_text ? 'var(--space-4)' : 'var(--space-8)',
        }}>
          {question.text}
        </h2>

        {/* Texto de ajuda */}
        {question.help_text && (
          <p style={{
            fontFamily: 'var(--font-body)',
            fontSize: 15,
            lineHeight: 1.6,
            color: 'var(--stone)',
            marginBottom: 'var(--space-6)',
          }}>
            {question.help_text}
          </p>
        )}

        {/* Opções (boolean / choice) — auto-avança */}
        {(question.type === 'boolean' || question.type === 'choice') && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {question.options.map(opt => (
              <OptionButton key={opt.id} option={opt} />
            ))}
          </div>
        )}

        {/* Input numérico */}
        {question.type === 'numeric' && (
          <div className="form-field" style={{ marginBottom: 0 }}>
            <input
              className="form-input"
              type="number"
              min="0"
              step="0.1"
              value={numericValue}
              onChange={e => setNumericValue(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleNumericSubmit(); }}
              placeholder="0"
              autoFocus
              style={{
                fontSize: 22,
                fontFamily: 'var(--font-mono)',
                padding: '14px 16px',
                letterSpacing: '-0.02em',
              }}
            />
          </div>
        )}

        {/* Input de texto */}
        {question.type === 'text' && (
          <div className="form-field" style={{ marginBottom: 0 }}>
            <textarea
              className="form-textarea"
              value={textValue}
              onChange={e => setTextValue(e.target.value)}
              rows={3}
              placeholder="Introduza a sua resposta"
              autoFocus
              style={{ fontSize: 16 }}
            />
          </div>
        )}

        {/* Navegação — sempre no fundo do card, posição estável entre questões */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 'var(--space-6)' }}>
          {canGoBack
            ? <button className="btn btn-ghost btn--sm" onClick={onBack} style={{ color: 'var(--stone)', padding: '6px 0' }}>← Voltar</button>
            : <span />
          }
          {needsExplicitSubmit
            ? <button
                className="btn btn-primary btn--sm"
                onClick={question.type === 'numeric' ? handleNumericSubmit : handleTextSubmit}
                disabled={question.type === 'numeric' ? !isNumericValid() : !textValue.trim()}
              >
                Continuar →
              </button>
            : <span />
          }
        </div>
      </div>

      {/* Nota / Dica — fora do card */}
      {question.tip && (
        <div className="q-tip-card__inner" style={{ marginTop: 'var(--space-6)' }}>
          <svg className="q-tip-card__icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <div className="q-tip-card__body">
            <span className="q-tip-card__label">Nota</span>
            <p className="q-tip-card__text">{question.tip}</p>
          </div>
        </div>
      )}
    </div>
  );
}
