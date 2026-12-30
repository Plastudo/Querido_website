import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Dialog from '../components/Dialog';
import QuoteResponseSummary from '../components/QuoteRequest/QuoteResponseSummary';
import { t, tc } from '../i18n';
import { fetchContractorQuotes } from '../services/contractorQuoteService';
import type { ContractorQuote } from '../types/quoteRequest';
import { divisionTitle, longDate, shortDate } from '../utils/quoteRequest';
import { euros } from '../utils/numbers';
import { vatDivisor, vatText } from '../utils/vat';

export default function ContractorQuotes() {
  const [quotes, setQuotes] = useState<ContractorQuote[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState<ContractorQuote | null>(null);

  useEffect(() => {
    fetchContractorQuotes().then(setQuotes, () => setFailed(true));
  }, []);

  if (!quotes) {
    return <main className="cq"><p className="qr-hint" role="status">{failed ? t('Não foi possível carregar as propostas. Atualize a página para tentar novamente.') : t('A carregar…')}</p></main>;
  }

  return (
    <main className="cq">
      <h1>{t('Propostas enviadas')}</h1>

      {quotes.length === 0 ? (
        <p className="cq-intro">{t('Ainda não guardou nenhuma. Quando responder a um pedido de orçamento, guarde a proposta na página que aparece depois de a enviar.')}</p>
      ) : (
        <>
          <p className="cq-intro">{t('Os pedidos a que respondeu e guardou nesta conta.')}</p>
          <ul className="cq-list">
            {quotes.map(q => {
              const { content, version, created_at: sentAt } = q.response;
              const vatNote = vatText(content);
              return (
                <li key={q.id}>
                  <div className="cq-what">
                    <h2>{tc(q.content.title)}{q.has_update && <span className="q-new">{t('Pedido atualizado')}</span>}</h2>
                    <p>{q.content.divisions.map(divisionTitle).join(' · ')}</p>
                    <p>
                      {t('Enviada a {{date}}', { date: shortDate(sentAt) })}{version > 1 && ` · ${t('Versão')} ${version}`}
                      {' · '}{q.token ? t('aberta até {{date}}', { date: shortDate(q.expires_at) }) : t('pedido encerrado')}
                    </p>
                  </div>
                  <div className="cq-total">
                    <strong>{euros(content.total / vatDivisor(content))}</strong>
                    <span>{vatNote ? t(vatNote) : content.vatIncluded && content.vatRate == null ? t('com IVA') : t('sem IVA')}</span>
                  </div>
                  <div className="cq-actions">
                    <button type="button" className="btn btn-secondary btn--sm" onClick={() => setShown(q)}>{t('Ver proposta')}</button>
                    {q.token && <Link className="qr-link" to={`/pedido/${q.token}`}>{q.has_update ? t('Rever a proposta') : t('Abrir pedido')}</Link>}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <aside className="cq-soon">
        <strong>{t('Clientes à procura de quem faça a obra')}<em>{t('Em breve')}</em></strong>
        <p>{t('Estamos a preparar a ligação entre empreiteiros e clientes que querem fazer obras.')}</p>
      </aside>

      {shown && (
        <Dialog
          title={tc(shown.content.title)}
          intro={t('Enviada a {{date}}', { date: longDate(shown.response.created_at) })}
          onClose={() => setShown(null)}
          footer={<button type="button" className="btn btn-secondary" onClick={() => setShown(null)}>{t('Fechar')}</button>}
        >
          <QuoteResponseSummary content={shown.content} response={shown.response.content} attachment={shown.response.attachment_name} />
        </Dialog>
      )}
    </main>
  );
}
