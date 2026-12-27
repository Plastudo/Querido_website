import { Fragment, useState, useEffect, useLayoutEffect, useRef } from 'react';
import type { QuestionWithOptions, OptionWithDetails } from '../../types/questionnaire';
import QuantityStepper from '../QuantityStepper';
import { t, tc } from '../../i18n';

interface Props {
  question: QuestionWithOptions;
  savedAnswer: string | number | undefined;
  categoryLabel: string;
  minCardHeight: number | null;
  onCardMeasured: (h: number) => void;
  onAnswerWithOption: (option: OptionWithDetails, addonOptions?: OptionWithDetails[]) => void;
  onAnswerMulti: (values: string[], options: OptionWithDetails[]) => void;
  onAnswerNumeric: (value: number) => void;
  onAnswerText: (value: string) => void;
  onAnswerCounter: (counts: Record<string, number>) => void;
  onBack: () => void;
  canGoBack: boolean;
}

// ── Simple markdown renderer (bold, bullets, paragraphs) ──────────────────────

function renderMarkdown(text: string): React.ReactNode {
  const paragraphs = text.split(/\n\n+/);
  return paragraphs.map((para, pi) => {
    const lines = para.split('\n');
    const isBulletBlock = lines.every(l => l.trimStart().startsWith('- ') || l.trim() === '');
    if (isBulletBlock) {
      return (
        <ul key={pi} style={{ margin: '0 0 10px', paddingLeft: 20, listStyle: 'disc' }}>
          {lines.filter(l => l.trim()).map((l, li) => (
            <li key={li} style={{ marginBottom: 3 }}>{renderInline(l.replace(/^-\s*/, ''))}</li>
          ))}
        </ul>
      );
    }
    return (
      <p key={pi} style={{ margin: '0 0 10px' }}>
        {lines.map((l, li) => (
          <span key={li}>{renderInline(l)}{li < lines.length - 1 && <br />}</span>
        ))}
      </p>
    );
  });
}

function renderInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) =>
    part.startsWith('**') && part.endsWith('**')
      ? <strong key={i}>{part.slice(2, -2)}</strong>
      : part
  );
}

// ── Botão de opção (single select: boolean + choice) ──────────────────────────
// Defined at module scope (not inside QuestionRenderer) so its identity is
// stable across renders — otherwise React treats it as a brand-new component
// type on every re-render and remounts every option, which visibly jitters
// when a question has many options (e.g. the sanitary-ware checklist).
function OptionButton({
  option,
  isSelected,
  linkedAddons,
  addonSelected,
  onSelect,
  onAddonToggle,
}: {
  option: OptionWithDetails;
  isSelected: boolean;
  linkedAddons: OptionWithDetails[];
  addonSelected: Set<string>;
  onSelect: (option: OptionWithDetails) => void;
  onAddonToggle: (value: string) => void;
}) {
  const [showInfo, setShowInfo] = useState(false);
  const handleClick = () => onSelect(option);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div
        role="button"
        tabIndex={0}
        onClick={handleClick}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') handleClick(); }}
        className={`q-option${isSelected ? ' is-selected' : ''}`}
      >
        <span className="q-option__key" />
        <span className="q-option__label" style={{ flex: 1 }}>{tc(option.label)}</span>
        {option.addon_info && (
          <div className="q-info"
            style={{ position: 'relative', flexShrink: 0 }}
            onClick={e => { e.stopPropagation(); setShowInfo(v => !v); }}
          >
            <div style={{
              width: 20, height: 20, borderRadius: '50%',
              border: '1.5px solid rgba(29,29,31,0.3)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 12, fontWeight: 700, color: 'rgba(29,29,31,0.5)',
              cursor: 'help',
            }}>?</div>
            {showInfo && (
              <div className="q-info__text" style={{
                position: 'absolute', right: 0, bottom: 28, zIndex: 10,
                background: '#fff', border: '1px solid rgba(29,29,31,0.12)',
                borderRadius: 'var(--radius)', padding: '12px 14px', width: 260,
                boxShadow: '0 4px 20px rgba(0,0,0,0.12)',
                fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: 1.5,
              }}>
                {tc(option.addon_info)}
              </div>
            )}
          </div>
        )}
      </div>
      {/* Linked add-ons — shown below this option when selected */}
      {isSelected && linkedAddons.map(addon => (
        <AddonCheckbox
          key={addon.id}
          option={addon}
          checked={addonSelected.has(addon.value)}
          onToggle={() => onAddonToggle(addon.value)}
          indent
        />
      ))}
    </div>
  );
}

// ── Checkbox option (multi_choice) ────────────────────────────────────────────
function CheckboxOption({ option, checked, onToggle }: { option: OptionWithDetails; checked: boolean; onToggle: () => void }) {
  const [showInfo, setShowInfo] = useState(false);
  return (
    <div
      role="checkbox"
      aria-checked={checked}
      tabIndex={0}
      onClick={onToggle}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') onToggle(); }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '13px 18px',
        background: checked ? 'var(--color-primary-bg)' : 'var(--color-bg-card)',
        border: `1.5px solid ${checked ? 'var(--color-primary)' : 'var(--color-border-input)'}`,
        borderRadius: 'var(--radius-input)',
        cursor: 'pointer',
        transition: 'border-color var(--transition-base), background var(--transition-base)',
        userSelect: 'none',
      }}
    >
      <div style={{
        width: 20, height: 20, borderRadius: 5, flexShrink: 0,
        border: `2px solid ${checked ? 'var(--color-primary)' : 'var(--color-border-input)'}`,
        background: checked ? 'var(--color-primary)' : 'transparent',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'all var(--transition-base)',
      }}>
        {checked && (
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M2 6l3 3 5-5" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </div>
      <span style={{ flex: 1, fontSize: 16, fontWeight: 500, color: 'var(--color-text-primary)' }}>
        {tc(option.label)}
      </span>
      {option.addon_info && (
        <div className="q-info"
          style={{ position: 'relative', flexShrink: 0 }}
          onClick={e => { e.stopPropagation(); setShowInfo(v => !v); }}
        >
          <div style={{
            width: 20, height: 20, borderRadius: '50%',
            border: '1.5px solid rgba(29,29,31,0.3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 12, fontWeight: 700, color: 'rgba(29,29,31,0.5)',
            cursor: 'help',
          }}>?</div>
          {showInfo && (
            <div className="q-info__text" style={{
              position: 'absolute', right: 0, bottom: 28, zIndex: 10,
              background: '#fff', border: '1px solid rgba(29,29,31,0.12)',
              borderRadius: 'var(--radius)', padding: '12px 14px', width: 260,
              boxShadow: '0 4px 20px rgba(0,0,0,0.12)',
              fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: 1.5,
            }}>
              {tc(option.addon_info)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Addon checkbox (with optional info tooltip) ───────────────────────────────
function AddonCheckbox({ option, checked, onToggle, indent }: { option: OptionWithDetails; checked: boolean; onToggle: () => void; indent?: boolean }) {
  const [showInfo, setShowInfo] = useState(false);
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '11px 16px',
        marginLeft: indent ? 16 : 0,
        background: checked ? 'color-mix(in srgb, var(--clay) 8%, white)' : 'rgba(29,29,31,0.03)',
        border: `1px solid ${checked ? 'var(--color-primary)' : 'var(--color-border-input)'}`,
        borderRadius: 'var(--radius)',
        cursor: 'pointer',
        userSelect: 'none',
      }}
      onClick={onToggle}
    >
      <div style={{
        width: 18, height: 18, borderRadius: 4, flexShrink: 0,
        border: `2px solid ${checked ? 'var(--color-primary)' : 'rgba(29,29,31,0.25)'}`,
        background: checked ? 'var(--color-primary)' : 'transparent',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'all var(--transition-base)',
      }}>
        {checked && (
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
            <path d="M1.5 5l2.5 2.5 4.5-4.5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </div>
      <span style={{ flex: 1, fontSize: 15, color: 'var(--color-text-primary)' }}>{tc(option.label)}</span>
      {option.addon_info && (
        <div className="q-info" style={{ position: 'relative' }}
          onClick={e => { e.stopPropagation(); setShowInfo(v => !v); }}>
          <div style={{
            width: 18, height: 18, borderRadius: '50%',
            border: '1.5px solid rgba(29,29,31,0.3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 11, fontWeight: 700, color: 'rgba(29,29,31,0.5)',
            cursor: 'help',
          }}>i</div>
          {showInfo && (
            <div className="q-info__text" style={{
              position: 'absolute', right: 0, bottom: 26, zIndex: 10,
              background: '#fff', border: '1px solid rgba(29,29,31,0.12)',
              borderRadius: 'var(--radius)', padding: '12px 14px', width: 260,
              boxShadow: '0 4px 20px rgba(0,0,0,0.12)',
              fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: 1.5,
            }}>
              {tc(option.addon_info)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function QuestionRenderer({
  question,
  savedAnswer: latestAnswer,
  categoryLabel,
  minCardHeight,
  onCardMeasured,
  onAnswerWithOption,
  onAnswerMulti,
  onAnswerNumeric,
  onAnswerText,
  onAnswerCounter,
  onBack,
  canGoBack,
}: Props) {
  // Fixa a resposta com que a pergunta abriu, para o cartão não mudar ao concluir
  const [savedAnswer] = useState(latestAnswer);
  const [numericValue, setNumericValue] = useState('');
  const [textValue, setTextValue] = useState('');
  const [multiSelected, setMultiSelected] = useState<Set<string>>(new Set());
  const [addonSelected, setAddonSelected] = useState<Set<string>>(new Set());
  const [pendingChoice, setPendingChoice] = useState<OptionWithDetails | null>(null);
  const [counterCounts, setCounterCounts] = useState<Record<string, number>>(() => {
    if (question.type !== 'counter' || savedAnswer === undefined) return {};
    try { return JSON.parse(String(savedAnswer)); } catch { return {}; }
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  // Parse savedAnswer — may be JSON array "[mainValue, addon1, ...]" when linked add-ons were selected
  const parsedSavedChoice = (() => {
    if (savedAnswer === undefined) return { mainValue: undefined, addonValues: [] as string[] };
    try {
      const parsed = JSON.parse(String(savedAnswer));
      if (Array.isArray(parsed)) return { mainValue: parsed[0] as string, addonValues: parsed.slice(1) as string[] };
    } catch { /* not JSON */ }
    return { mainValue: String(savedAnswer), addonValues: [] as string[] };
  })();

  useLayoutEffect(() => {
    if (cardRef.current) {
      onCardMeasured(cardRef.current.offsetHeight);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Encosta a borda direita do cartão à linha de 48px mais próxima.
  // useLayoutEffect (not useEffect) so the snap applies before the browser
  // paints — otherwise the card flashes at its unsnapped position for a
  // frame and then jumps, which reads as a visible twitch on every question.
  useLayoutEffect(() => {
    const GRID = 48;
    const el = containerRef.current;
    if (!el) return;
    const stage = (el.closest('.q-stage') as HTMLElement | null) ?? el;

    const snap = () => stage.style.setProperty('--snap-right', `${el.clientWidth % GRID}px`);

    // React only to actual window resizes, not a ResizeObserver on `el` itself.
    // Observing `el` and writing margins back onto a descendant of `el` is a
    // feedback loop waiting to happen: growing content (counter rows, addon
    // checkboxes) can toggle the panel's scrollbar, which changes `el`'s own
    // width, which re-triggers the observer — a runaway resize loop the browser
    // reports as "ResizeObserver loop completed with undelivered notifications"
    // and that reads as the page endlessly jumping. Window resize is decoupled
    // from `el`'s content-driven size, so it can't feed back into itself.
    let raf = 0;
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(snap);
    };
    window.addEventListener('resize', onResize);
    snap();
    return () => {
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    setNumericValue(
      question.type === 'numeric' && savedAnswer !== undefined ? String(savedAnswer) : '',
    );
    setTextValue(
      question.type === 'text' && savedAnswer !== undefined ? String(savedAnswer) : '',
    );
    if (question.type === 'multi_choice') {
      let values: string[] = [];
      try { values = JSON.parse(String(savedAnswer ?? '[]')); } catch { /* not JSON */ }
      const isAddon = (value: string) => question.options.some(o => o.is_addon && o.value === value);
      setMultiSelected(new Set(values.filter(v => !isAddon(v))));
      setAddonSelected(new Set(values.filter(isAddon)));
    } else {
      setMultiSelected(new Set());
      setAddonSelected(new Set(parsedSavedChoice.addonValues));
    }
    setPendingChoice(null);
    if (question.type === 'counter') {
      try { setCounterCounts(JSON.parse(String(savedAnswer ?? '{}'))); } catch { setCounterCounts({}); }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const mainOptions = question.options.filter(o => !o.is_addon);
  const globalAddonOptions = question.options.filter(o => o.is_addon && !o.parent_option_id);
  // Map from parent option id → linked add-ons
  const linkedAddonsMap = new Map<number, OptionWithDetails[]>();
  for (const o of question.options.filter(o => o.is_addon && o.parent_option_id != null)) {
    const list = linkedAddonsMap.get(o.parent_option_id!) ?? [];
    list.push(o);
    linkedAddonsMap.set(o.parent_option_id!, list);
  }
  const hasLinkedAddons = linkedAddonsMap.size > 0;

  const handleMultiToggle = (option: OptionWithDetails) => {
    const next = new Set(multiSelected);
    if (next.delete(option.value)) {
      const linked = new Set(linkedAddonsMap.get(option.id)?.map(o => o.value));
      setAddonSelected(prev => new Set([...prev].filter(v => !linked.has(v))));
    } else {
      next.add(option.value);
    }
    setMultiSelected(next);
  };

  const handleAddonToggle = (value: string) => {
    setAddonSelected(prev => {
      const next = new Set(prev);
      next.has(value) ? next.delete(value) : next.add(value);
      return next;
    });
  };

  const handleMultiSubmit = () => {
    const allSelected = new Set([...multiSelected, ...addonSelected]);
    const selectedOptions = question.options.filter(o => allSelected.has(o.value));
    onAnswerMulti([...allSelected], selectedOptions);
  };

  const handleOptionSelect = (option: OptionWithDetails) => {
    if (hasLinkedAddons) {
      // Select without auto-advancing — user must click Continuar
      setPendingChoice(option);
      setAddonSelected(new Set());
    } else {
      onAnswerWithOption(option);
    }
  };

  const savedChoice = mainOptions.find(o => o.value === parsedSavedChoice.mainValue) ?? null;
  const currentChoice = pendingChoice ?? savedChoice;
  const choiceNeedsSubmit = (question.type === 'boolean' || question.type === 'choice') && currentChoice != null;
  const needsExplicitSubmit = question.type === 'numeric' || question.type === 'text' || question.type === 'multi_choice' || question.type === 'counter' || choiceNeedsSubmit;

  const handleContinue = () => {
    if (choiceNeedsSubmit) {
      const selectedAddons = question.options.filter(o => o.is_addon && addonSelected.has(o.value));
      onAnswerWithOption(currentChoice, selectedAddons.length > 0 ? selectedAddons : undefined);
    } else if (question.type === 'counter') {
      onAnswerCounter(counterCounts);
    } else if (question.type === 'numeric') {
      handleNumericSubmit();
    } else if (question.type === 'multi_choice') {
      handleMultiSubmit();
    } else {
      handleTextSubmit();
    }
  };

  const isContinueDisabled =
    choiceNeedsSubmit ? false
    : question.type === 'counter' ? !Object.values(counterCounts).some(v => v > 0)
    : question.type === 'numeric' ? !isNumericValid()
    : question.type === 'multi_choice' ? multiSelected.size === 0
    : question.type === 'text' ? !textValue.trim()
    : false;

  return (
    <div ref={containerRef} style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>

      {/* Card branco com cruzes nos cantos */}
      <div
        ref={cardRef}
        className="q-question-card"
        style={{
          marginRight: 'var(--snap-right, 0px)',
          ...(minCardHeight !== null ? { minHeight: minCardHeight } : {}),
        }}
      >
        <span className="q-tick" aria-hidden="true" />
        <span className="q-tick" aria-hidden="true" />
        <span className="q-tick" aria-hidden="true" />
        <span className="q-tick" aria-hidden="true" />

        {/* Identificação da divisão — canto superior direito */}
        <div className="q-question-division">
          <span style={{
            display: 'block', width: 5, height: 5, borderRadius: '50%',
            background: 'var(--clay)', flexShrink: 0,
          }} />
          <span className="q-label" style={{ color: 'var(--stone)' }}>{tc(categoryLabel)}</span>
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
          {tc(question.text)}
        </h2>

        {/* Texto de ajuda */}
        {question.help_text && (
          <div style={{
            fontFamily: 'var(--font-body)',
            fontSize: 15,
            lineHeight: 1.6,
            color: 'var(--stone)',
            marginBottom: 'var(--space-6)',
          }}>
            {renderMarkdown(tc(question.help_text))}
          </div>
        )}

        {/* Opções (boolean / choice) */}
        {(question.type === 'boolean' || question.type === 'choice') && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              {mainOptions.map(opt => (
                <OptionButton
                  key={opt.id}
                  option={opt}
                  isSelected={currentChoice?.value === opt.value}
                  linkedAddons={linkedAddonsMap.get(opt.id) ?? []}
                  addonSelected={addonSelected}
                  onSelect={handleOptionSelect}
                  onAddonToggle={handleAddonToggle}
                />
              ))}
            </div>
            {globalAddonOptions.length > 0 && (
              <div style={{ marginTop: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em', margin: '0 0 8px' }}>
                  {t('Extras opcionais')}
                </p>
                {globalAddonOptions.map(opt => (
                  <AddonCheckbox
                    key={opt.id}
                    option={opt}
                    checked={addonSelected.has(opt.value)}
                    onToggle={() => handleAddonToggle(opt.value)}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {/* Multi-select (multi_choice) */}
        {question.type === 'multi_choice' && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              {mainOptions.map(opt => (
                <Fragment key={opt.id}>
                  <CheckboxOption
                    option={opt}
                    checked={multiSelected.has(opt.value)}
                    onToggle={() => handleMultiToggle(opt)}
                  />
                  {multiSelected.has(opt.value) && linkedAddonsMap.get(opt.id)?.map(addon => (
                    <AddonCheckbox
                      key={addon.id}
                      option={addon}
                      checked={addonSelected.has(addon.value)}
                      onToggle={() => handleAddonToggle(addon.value)}
                      indent
                    />
                  ))}
                </Fragment>
              ))}
            </div>
            {globalAddonOptions.length > 0 && (
              <div style={{ marginTop: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em', margin: '0 0 8px' }}>
                  {t('Extras opcionais')}
                </p>
                {globalAddonOptions.map(opt => (
                  <AddonCheckbox
                    key={opt.id}
                    option={opt}
                    checked={addonSelected.has(opt.value)}
                    onToggle={() => handleAddonToggle(opt.value)}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {/* Counter (+/− por opção com estore opcional) */}
        {question.type === 'counter' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {mainOptions.map(opt => {
              const qty = counterCounts[opt.value] ?? 0;
              const unitCost = opt.costs.reduce((s, c) => s + Number(c.value), 0);
              const linkedAddons = linkedAddonsMap.get(opt.id) ?? [];
              return (
                <div key={opt.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{
                    display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px 12px',
                    padding: '12px 16px',
                    background: qty > 0 ? 'color-mix(in srgb, var(--clay) 8%, white)' : 'var(--paper)',
                    border: `1.5px solid ${qty > 0 ? 'var(--clay)' : 'var(--line-2)'}`,
                    borderRadius: 'var(--radius)',
                    transition: 'border-color 0.15s, background 0.15s',
                  }}>
                    <div style={{ flex: '1 1 100px', minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 }}>
                      <span style={{ fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 500, color: 'var(--ink)' }}>
                        {tc(opt.label)}
                      </span>
                      {unitCost > 0 && (
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--stone)', whiteSpace: 'nowrap' }}>
                          ~{unitCost.toLocaleString('pt-PT')}{t('€/un')}
                        </span>
                      )}
                    </div>
                    <QuantityStepper
                      label={tc(opt.label)}
                      value={qty}
                      integer
                      live
                      onChange={n => setCounterCounts(prev => {
                        const next = { ...prev, [opt.value]: n };
                        for (const addon of linkedAddons) {
                          if (next[addon.value] > 0) next[addon.value] = n;
                        }
                        return next;
                      })}
                    />
                  </div>
                  {qty > 0 && linkedAddons.map(addon => {
                    const addonCost = addon.costs.reduce((s, c) => s + Number(c.value), 0);
                    const checked = (counterCounts[addon.value] ?? 0) > 0;
                    return (
                      <div
                        key={addon.id}
                        onClick={() => setCounterCounts(prev => ({ ...prev, [addon.value]: checked ? 0 : (prev[opt.value] ?? 0) }))}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 10,
                          padding: '9px 14px', marginLeft: 16,
                          background: checked ? 'color-mix(in srgb, var(--clay) 6%, white)' : 'rgba(0,0,0,0.02)',
                          border: `1px solid ${checked ? 'var(--clay)' : 'var(--line-2)'}`,
                          borderRadius: 'var(--radius)', cursor: 'pointer', userSelect: 'none',
                        }}
                      >
                        <div style={{
                          width: 16, height: 16, borderRadius: 3, flexShrink: 0,
                          border: `1.5px solid ${checked ? 'var(--clay)' : 'var(--line-2)'}`,
                          background: checked ? 'var(--clay)' : 'transparent',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}>
                          {checked && <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M1.5 5l2.5 2.5 4.5-4.5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                        </div>
                        <span style={{ flex: 1, fontFamily: 'var(--font-body)', fontSize: 13, color: 'var(--ink)' }}>
                          {tc(addon.label)}
                        </span>
                        {addonCost > 0 && (
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--stone)' }}>
                            +{addonCost.toLocaleString('pt-PT')}{t('€/un')}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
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
              onWheel={e => e.currentTarget.blur()}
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
              placeholder={t('Introduza a sua resposta')}
              autoFocus
              style={{ fontSize: 16 }}
            />
          </div>
        )}

        {/* Navegação — sempre no fundo do card, posição estável entre questões */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 'var(--space-6)' }}>
          {canGoBack
            ? <button className="btn btn-ghost" onClick={onBack} style={{ paddingInline: 0 }}>{t('← Voltar')}</button>
            : <span />
          }
          {needsExplicitSubmit
            ? <button
                className="btn btn-primary"
                onClick={handleContinue}
                disabled={isContinueDisabled}
              >
                {t('Continuar →')}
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
            <span className="q-tip-card__label">{t('Nota')}</span>
            <p className="q-tip-card__text">{tc(question.tip)}</p>
          </div>
        </div>
      )}
    </div>
  );
}
