import { useState, type ReactNode } from 'react';
import type { QuoteResponse } from '../../types/quoteRequest';
import { t } from '../../i18n';
import { longDate } from '../../utils/quoteRequest';
import Dialog from '../Dialog';
import QuoteResponseSummary from './QuoteResponseSummary';

interface Props {
  /** Da versão mais recente para a mais antiga */
  responses: QuoteResponse[];
  actions?: ReactNode;
  onClose: () => void;
}

export default function QuoteResponseDialog({ responses, actions, onClose }: Props) {
  const [shown, setShown] = useState(responses[0]);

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
            <button key={r.id} type="button" className="bw-pill bw-pill--sm" aria-pressed={r === shown} onClick={() => setShown(r)}>
              {t('Versão')} {r.version}{i === 0 && ` (${t('atual')})`}
            </button>
          ))}
        </div>
      )}
      <QuoteResponseSummary content={shown.request.content} response={shown.content} />
      {actions}
    </Dialog>
  );
}
