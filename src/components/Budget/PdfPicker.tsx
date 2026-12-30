import { useId, useState } from 'react';
import { t } from '../../i18n';

const MAX_MB = 10;

/** Escolhe um PDF para ler no momento. O ficheiro não é enviado nem guardado. */
export default function PdfPicker({ onPick }: { onPick: (file: File) => Promise<void> }) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const problem = file.size > MAX_MB * 1024 * 1024
      ? t('O ficheiro tem mais de {{n}} MB.', { n: MAX_MB })
      : (await file.slice(0, 1024).text()).includes('%PDF-') ? null : t('O ficheiro não é um PDF.');
    setError(problem);
    if (!problem) await onPick(file);
  };

  return (
    <div className="qa-file">
      <label htmlFor={id} className="btn btn-secondary btn--sm">{t('Escolher ficheiro')}</label>
      <input id={id} type="file" accept="application/pdf,.pdf" onChange={e => { void handleFile(e.target.files?.[0]); e.target.value = ''; }} />
      {error && <p className="qr-error" role="alert">{error}</p>}
    </div>
  );
}
