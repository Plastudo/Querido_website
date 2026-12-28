import { useId, useState } from 'react';
import type { QuoteAttachment } from '../../types/quoteRequest';
import { t } from '../../i18n';
import { checkAttachment, MAX_ATTACHMENT_MB } from '../../services/quoteResponseService';

interface Props {
  label: string;
  attachment: File | QuoteAttachment | null;
  onChange: (file: File | null) => void;
}

export default function AttachmentField({ label, attachment, onChange }: Props) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const problem = await checkAttachment(file);
    setError(problem && (problem === 'size'
      ? t('O ficheiro tem mais de {{n}} MB.', { n: MAX_ATTACHMENT_MB })
      : t('O ficheiro não é um PDF.')));
    if (!problem) onChange(file);
  };

  return (
    <div className="qa-file">
      <span className="qa-label">{label}</span>
      {attachment && <strong>{attachment.name}</strong>}
      <div className="qa-file__actions">
        <label htmlFor={id} className="btn btn-secondary btn--sm">{attachment ? t('Trocar ficheiro') : t('Escolher ficheiro')}</label>
        <input id={id} type="file" accept="application/pdf,.pdf" onChange={e => { void handleFile(e.target.files?.[0]); e.target.value = ''; }} />
        {attachment && <button type="button" className="qr-link" onClick={() => onChange(null)}>{t('Retirar')}</button>}
      </div>
      {error && <p className="qr-error" role="alert">{error}</p>}
    </div>
  );
}
