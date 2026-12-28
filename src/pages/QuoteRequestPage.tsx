import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import QuoteRequestContent from '../components/QuoteRequest/QuoteRequestContent';
import i18n, { isEnglish, t, tc } from '../i18n';
import { fetchPublicQuoteRequest, markQuoteLinkOpened } from '../services/quoteRequestService';
import type { PublicQuoteRequest } from '../types/quoteRequest';
import { downloadQuoteRequest } from '../utils/downloadQuoteRequest';
import { longDate } from '../utils/quoteRequest';

const UNAVAILABLE = {
  invalid: { title: 'Este link não é válido', text: 'Confirme se o endereço está completo ou peça um novo link a quem lho enviou.' },
  disabled: { title: 'Este pedido já não está disponível', text: 'O link foi desativado por quem o criou. Se precisar, peça-lhe um novo.' },
  expired: { title: 'Este pedido expirou', text: 'O prazo deste link terminou. Se ainda quiser responder, peça um novo a quem lho enviou.' },
  failed: { title: 'Não foi possível abrir o pedido', text: 'Verifique a ligação à internet e tente novamente.' },
};

export default function QuoteRequestPage() {
  const { token = '' } = useParams<{ token: string }>();
  const [request, setRequest] = useState<PublicQuoteRequest | { status: 'failed' } | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadFailed, setDownloadFailed] = useState(false);

  useEffect(() => {
    const robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex, nofollow';
    document.head.append(robots);
    return () => robots.remove();
  }, []);

  useEffect(() => {
    let active = true;
    fetchPublicQuoteRequest(token).then(
      result => {
        if (!active) return;
        setRequest(result);
        if (result.status === 'active') void markQuoteLinkOpened(token).catch(() => {});
      },
      () => { if (active) setRequest({ status: 'failed' }); },
    );
    return () => { active = false; };
  }, [token]);

  const download = async () => {
    if (request?.status !== 'active') return;
    setIsDownloading(true);
    setDownloadFailed(false);
    try {
      await downloadQuoteRequest({ version: request.version, createdAt: request.created_at, content: request.content });
    } catch {
      setDownloadFailed(true);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="qr-page">
      <header className="qr-page__bar">
        <span className="navbar__logo">Pato<span className="navbar__mark" />Bravo</span>
        <button className="btn btn-ghost btn--sm" onClick={() => i18n.changeLanguage(isEnglish() ? 'pt' : 'en')} aria-label={isEnglish() ? 'Mudar para português' : 'Switch to English'}>
          {isEnglish() ? 'PT' : 'EN'}
        </button>
      </header>

      <main>
        {!request && <p className="qr-hint">{t('A carregar…')}</p>}

        {request && request.status !== 'active' && (
          <div className="qr-page__empty">
            <h1>{t(UNAVAILABLE[request.status].title)}</h1>
            <p>{t(UNAVAILABLE[request.status].text)}</p>
          </div>
        )}

        {request?.status === 'active' && (
          <>
            <div className="qr-page__head">
              <span className="q-label">{t('Pedido de orçamento')}</span>
              <h1>{tc(request.content.title)}</h1>
              <p>
                {t('Para {{name}}', { name: request.contractor_name })} · {longDate(request.created_at)} · {t('Versão')} {request.version}
              </p>
              <button className="btn btn-primary" onClick={download} disabled={isDownloading}>{t('Descarregar PDF')}</button>
              {downloadFailed && <p className="qr-error" role="alert">{t('Não foi possível descarregar o PDF. Verifique a ligação à internet e tente novamente.')}</p>}
            </div>
            <QuoteRequestContent content={request.content} />
            <p className="qr-hint">
              {t('Envie a sua proposta diretamente a quem lhe enviou este pedido.')} {t('Este link é válido até {{date}}.', { date: longDate(request.expires_at) })}
            </p>
          </>
        )}
      </main>
    </div>
  );
}
