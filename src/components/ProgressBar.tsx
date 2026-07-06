interface Props {
  progress: number; // 0–100
  steps?: number;   // mantido por compat., não usado
}

export default function ProgressBar({ progress }: Props) {
  const pct = Math.max(0, Math.min(100, progress));
  const fillW = pct === 0 ? 0 : Math.max(pct, 2);
  const showLabel = pct >= 10;

  return (
    <div
      className="tape"
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {pct > 0 && (
        <div className="tape__fill" style={{ width: `${fillW}%` }}>
          {showLabel && <span className="tape__pct">{pct}%</span>}
        </div>
      )}
    </div>
  );
}
