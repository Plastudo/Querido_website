import { useState } from 'react';
import type { QuoteRequest } from '../../types/quoteRequest';
import { t } from '../../i18n';
import { importQuoteResponse } from '../../services/quoteResponseService';
import type { FilledRequest } from '../../utils/filledRequest';
import { draftErrors, draftTotal, toResponseInput, type DraftError } from '../../utils/quoteResponse';
import { euros } from '../../utils/numbers';
import Dialog from '../Dialog';
import QuoteResponseForm from './QuoteResponseForm';

interface Props {
  file: File;
  filled: FilledRequest<QuoteRequest>;
  onSaved: () => Promise<void>;
  onClose: () => void;
}

/** O cliente confirma o que foi lido do PDF antes de entrar na comparação. */
export default function FilledRequestDialog({ file, filled: { request, draft: read, warnings }, onSaved, onClose }: Props) {
  const [draft, setDraft] = useState(read);
  const [errors, setErrors] = useState<DraftError[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = async () => {
    const found = draftErrors(draft, request.content, true, true);
    setErrors(found);
    if (found.length > 0) {
      const target = document.querySelector<HTMLElement>(`.qr [data-field="${CSS.escape(found[0].field)}"]`);
      target?.scrollIntoView({ block: 'center' });
      return;
    }
    setIsSaving(true);
    setFailed(false);
    try {
      await importQuoteResponse(request.id, toResponseInput(draft, request.content), file);
      await onSaved();
    } catch {
      setFailed(true);
      setIsSaving(false);
    }
  };

  return (
    <Dialog
      title={t('Confirme o que foi lido do PDF')}
      intro={`${file.name} · ${t('Versão')} ${request.version}`}
      keepsOpen
      onClose={onClose}
      footer={(
        <>
          {(failed || errors.length > 0) && (
            <p className="qr-error" role="alert">{failed ? t('Não foi possível guardar a proposta. Tente novamente.') : t('Campos por corrigir: {{n}}', { n: errors.length })}</p>
          )}
          <div className="cf__total"><span>{t('Total')}</span><strong>{euros(draftTotal(draft, request.content))}</strong></div>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isSaving}>{t('Cancelar')}</button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={isSaving}>{isSaving ? t('A guardar…') : t('Guardar proposta')}</button>
        </>
      )}
    >
      {warnings.length > 0 && (
        <div className="qr-warning" role="status">
          <p><strong>{t('Confirme com o empreiteiro:')}</strong></p>
          <ul>{warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
        </div>
      )}
      <QuoteResponseForm
        content={request.content}
        draft={draft}
        onChange={patch => setDraft(d => ({ ...d, ...patch }))}
        attachment={file}
        onAttachmentChange={() => {}}
        errors={errors}
        strict={false}
      />
    </Dialog>
  );
}
