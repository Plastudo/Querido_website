import { useState, type ReactNode } from 'react';
import type { QuoteResponse } from '../../types/quoteRequest';
import { t } from '../../i18n';
import { downloadAttachment } from '../../services/quoteResponseService';
import { longDate } from '../../utils/quoteRequest';
import Dialog from './Dialog';
import QuoteResponseSummary from './QuoteResponseSummary';

interface Props {
  /** Da versão mais recente para a mais antiga */
  responses: QuoteResponse[];
  actions?: ReactNode;
  onClose: () => void;
}

export default function QuoteResponseDialog({ responses, actions, onClose }: Props) {
  const [shown, setShown] = useState(responses[0]);
  const [failed, setFailed] = useState(false);
  const { attachment_path: path, attachment_name: name } = shown;

  const download = async () => {
    setFailed(false);
    try {
      await downloadAttachment({ path: path!, name: name ?? '' });
    } catch {
      setFailed(true);
    }
  };

  return (
    <Dialog
      title={shown.content.name}
      intro={`${shown.link_id ? t('Proposta recebida pelo link a {{date}}.', { date: longDate(shown.created_at) }) : t('Proposta lida do PDF a {{date}}.', { date: longDate(shown.created_at) })} ${t('Responde à versão {{n}} do pedido.', { n: shown.request.version })}`}
      onClose={onClose}
      footer={<button type="button" className="btn btn-secondary" onClick={onClose}>{t('Fechar')}</button>}
    >
      {responses.length > 1 && (
        <div className="qr-choices qs-versions" role="group" aria-label={t('Versões da proposta')}>
          {responses.map((r, i) => (
            <button key={r.id} type="button" className="bw-pill bw-pill--sm" aria-pressed={r === shown} onClick={() => { setShown(r); setFailed(false); }}>
              {t('Versão')} {r.version}{i === 0 && ` (${t('atual')})`}
            </button>
          ))}
        </div>
      )}
      <QuoteResponseSummary
        content={shown.request.content}
        response={shown.content}
        attachment={path && <button type="button" className="qr-link" onClick={download}>{t('Descarregar {{name}}', { name: name ?? 'PDF' })}</button>}
      />
      {failed && <p className="qr-error" role="alert">{t('Não foi possível descarregar o ficheiro. Tente novamente.')}</p>}
      {actions}
    </Dialog>
  );
}
