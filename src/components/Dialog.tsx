import { useEffect, useId, useRef, type ReactNode } from 'react';

interface Props {
  title: ReactNode;
  intro?: ReactNode;
  footer: ReactNode;
  children: ReactNode;
  onClose: () => void;
  /** Não fecha ao tocar fora, para não perder o que está escrito */
  keepsOpen?: boolean;
}

export default function Dialog({ title, intro, footer, children, onClose, keepsOpen = false }: Props) {
  const id = useId();
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => { boxRef.current?.focus(); }, []);

  useEffect(() => {
    const closeOnEscape = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  return (
    <div role="presentation" className="cf qr" onClick={e => { if (e.target === e.currentTarget && !keepsOpen) onClose(); }}>
      <div ref={boxRef} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} className="cf__box">
        <div className="cf__head">
          <h2 id={id}>{title}</h2>
          {intro && <p>{intro}</p>}
        </div>
        <div className="cf__body">{children}</div>
        <div className="cf__foot qr-foot">{footer}</div>
      </div>
    </div>
  );
}
