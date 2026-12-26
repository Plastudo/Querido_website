import { useState } from 'react';
import { parseNum, qtyFmt } from '../utils/numbers';
import { t } from '../i18n';

interface NumberInputProps {
  label: string;
  value: string;
  className: string;
  autoFocus?: boolean;
  parse: (text: string) => number;
  onCommit: (value: number) => void;
  live?: boolean;
}

/** Grava ao sair do campo ou com Enter (com `live`, a cada tecla); texto sem números repõe o valor. */
export function NumberInput({ label, value, className, autoFocus, parse, onCommit, live }: NumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = (text: string) => {
    if (text !== value && /\d/.test(text)) onCommit(Math.max(0, parse(text)));
  };
  return (
    <input
      className={className}
      type="text"
      inputMode="decimal"
      aria-label={label}
      autoFocus={autoFocus}
      value={draft ?? value}
      onFocus={e => e.target.select()}
      onChange={e => {
        setDraft(e.target.value);
        if (live) commit(e.target.value);
      }}
      onBlur={() => {
        if (draft != null) commit(draft);
        setDraft(null);
      }}
      onKeyDown={e => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') setDraft(null);
      }}
    />
  );
}

interface QuantityStepperProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  integer?: boolean;
  live?: boolean;
}

const icon = (d: string) => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);

export default function QuantityStepper({ label, value, onChange, integer, live }: QuantityStepperProps) {
  const step = (by: number) => onChange(Math.max(0, Math.round((value + by) * 100) / 100));
  const text = qtyFmt(value);
  return (
    <div className="bw-step">
      <button type="button" aria-label={t('Diminuir a quantidade de {{label}}', { label })} disabled={value <= 0} onClick={() => step(-1)}>{icon('M5 12h14')}</button>
      <NumberInput
        className={`bw-step__value${text.length > 4 ? ' bw-step__value--long' : ''}`}
        label={t('Quantidade de {{label}}', { label })}
        value={text}
        parse={integer ? s => Math.floor(parseNum(s)) : parseNum}
        onCommit={onChange}
        live={live}
      />
      <button type="button" aria-label={t('Aumentar a quantidade de {{label}}', { label })} onClick={() => step(1)}>{icon('M12 5v14M5 12h14')}</button>
    </div>
  );
}
