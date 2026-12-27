import { useEffect, useRef, useState } from 'react';
import { isEnglish, t, tc } from '../../i18n';

interface Props {
  themes: string[];
  current: number;
  percent: number;
}

const HEAD = 45;
const START = 14;
const LABEL_GAP = 8;

export default function TapeProgress({ themes, current, percent }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const rulerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; labels: number[] }>({ width: 0, labels: [] });

  const english = isEnglish();
  useEffect(() => {
    const root = rootRef.current;
    const ruler = rulerRef.current;
    if (!root || !ruler) return;
    const observer = new ResizeObserver(() => setSize({
      width: root.clientWidth,
      labels: [...ruler.children].map(el => Math.ceil(el.getBoundingClientRect().width)),
    }));
    observer.observe(root);
    observer.observe(ruler);
    return () => observer.disconnect();
  }, [themes, english]);

  const { width, labels } = size;
  const count = themes.length;
  const textWidth = labels.reduce((sum, w) => sum + w + LABEL_GAP, 0);
  const compact = width > 0 && textWidth > width;
  const spare = (width - labels.reduce((sum, w) => sum + w, 0)) / Math.max(count, 1);
  const ends = labels.reduce<number[]>((acc, w) => [...acc, (acc[acc.length - 1] ?? 0) + w + spare], []);

  const last = width - HEAD;
  const center = ((ends[current - 1] ?? 0) + (ends[current] ?? 0)) / 2;
  const step = count > 1 ? current / (count - 1) : percent / 100;
  const target = compact ? START + (last - START) * step : center - HEAD / 2;
  const head = percent === 100 ? last : Math.max(START, Math.min(last, target));

  return (
    <div
      ref={rootRef}
      className={`qt${compact ? ' is-compact' : ''}`}
      role="progressbar"
      aria-label={t('Progresso do questionário')}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={`${percent}%, ${tc(themes[current] ?? '')}`}
    >
      <div className="qt__clip" aria-hidden="true">
        <div ref={rulerRef} className="qt__ruler">
          {themes.map((name, i) => <span key={i}>{tc(name)}</span>)}
        </div>
      </div>

      {width > 0 && (
        <>
          {!compact && ends.slice(0, -1).map((x, i) => (
            x > head + HEAD ? <span key={i} className="qt__mark" style={{ left: x }} /> : null
          ))}
          <div className="qt__blade" style={{ width: head }} />
          <span className="qt__hook" />
          <div className="qt__head" style={{ left: head }}>
            <span>{percent}<small>%</small></span>
          </div>
          <div className="qt__names" aria-hidden="true">
            {compact
              ? <span className="is-current">{tc(themes[current] ?? '')}</span>
              : themes.map((name, i) => (
                  <span key={i} className={i === current ? 'is-current' : undefined} style={{ width: labels[i] + spare }}>
                    {tc(name)}
                  </span>
                ))}
          </div>
        </>
      )}
    </div>
  );
}
