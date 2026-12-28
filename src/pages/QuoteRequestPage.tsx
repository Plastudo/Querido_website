import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import QuoteRequestContent from '../components/QuoteRequest/QuoteRequestContent';
import QuoteResponseForm from '../components/QuoteRequest/QuoteResponseForm';
import QuoteResponseSummary from '../components/QuoteRequest/QuoteResponseSummary';
import QuoteSent from '../components/QuoteRequest/QuoteSent';
import i18n, { isEnglish, t, tc } from '../i18n';
import { fetchPublicQuoteRequest, markQuoteLinkOpened } from '../services/quoteRequestService';
import { submitQuoteResponse, type SubmitStatus } from '../services/quoteResponseService';
import type { PublicQuoteRequest, QuoteAttachment } from '../types/quoteRequest';
import { downloadQuoteRequest } from '../utils/downloadQuoteRequest';
import { loadDraft, saveDraft } from '../utils/quoteDraft';
import { longDate } from '../utils/quoteRequest';
import { draftErrors, draftTotal, emptyDraft, euros, renewedDraft, toDraft, toResponseContent, toResponseInput, type DraftError, type ResponseDraft } from '../utils/quoteResponse';

const UNAVAILABLE = {
  invalid: { title: 'Este link não é válido', text: 'Confirme se o endereço está completo ou peça um novo link a quem lho enviou.' },
  disabled: { title: 'Este pedido já não está disponível', text: 'O link foi desativado por quem o criou. Se precisar, peça-lhe um novo.' },
  expired: { title: 'Este pedido expirou', text: 'O prazo deste link terminou. Se ainda quiser responder, peça um novo a quem lho enviou.' },
  failed: { title: 'Não foi possível abrir o pedido', text: 'Verifique a ligação à internet e tente novamente.' },
};

type ActiveRequest = Extract<PublicQuoteRequest, { status: 'active' }>;

export default function QuoteRequestPage() {
  const { token = '' } = useParams<{ token: string }>();
  const [request, setRequest] = useState<PublicQuoteRequest | { status: 'failed' } | null>(null);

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

        {request?.status === 'active' && <Respond key={token} token={token} request={request} onChanged={setRequest} />}
      </main>
    </div>
  );
}

type Step = 'request' | 'form' | 'review' | 'sent';

function Respond({ token, request, onChanged }: { token: string; request: ActiveRequest; onChanged: (request: PublicQuoteRequest) => void }) {
  const { content, response, previous } = request;
  const isRenewed = !response && !!previous;
  const [step, setStep] = useState<Step>('request');
  const [draft, setDraft] = useState<ResponseDraft | null>(() => loadDraft(token));
  const [isDraftSaved, setIsDraftSaved] = useState(true);
  const [attachment, setAttachment] = useState<File | QuoteAttachment | null>(null);
  const [errors, setErrors] = useState<DraftError[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const sentAttachment = response?.attachment_path
    ? { path: response.attachment_path, name: response.attachment_name ?? '' }
    : null;

  const go = (next: Step) => {
    setFailure(null);
    setStep(next);
    window.scrollTo(0, 0);
    topRef.current?.focus({ preventScroll: true });
  };

  const change = (patch: Partial<ResponseDraft>) => {
    const next = { ...(draft ?? emptyDraft(request.contractor_name)), ...patch };
    setDraft(next);
    setIsDraftSaved(saveDraft(token, next));
    if (errors.length > 0) setErrors(draftErrors(next, content, !!attachment, true));
  };

  const changeAttachment = (file: File | null) => {
    setAttachment(file);
    if (errors.length > 0 && draft) setErrors(draftErrors(draft, content, !!file, true));
  };

  const startForm = () => {
    if (!draft) setDraft(response ? toDraft(response.content, content, !!sentAttachment) : previous ? renewedDraft(previous, content) : emptyDraft(request.contractor_name));
    if (!attachment) setAttachment(sentAttachment);
    go('form');
  };

  const review = (e: React.FormEvent) => {
    e.preventDefault();
    const found = draftErrors(draft!, content, !!attachment, true);
    setErrors(found);
    if (found.length === 0) { go('review'); return; }
    const target = document.querySelector<HTMLElement>(`[data-field="${CSS.escape(found[0].field)}"]`);
    target?.scrollIntoView({ block: 'center' });
    target?.querySelector<HTMLElement>('input, textarea, button')?.focus({ preventScroll: true });
  };

  const send = async () => {
    setIsBusy(true);
    setFailure(null);
    try {
      const status: SubmitStatus = await submitQuoteResponse(token, toResponseInput(draft!, content), draft!.mode === 'pdf' ? attachment : null);
      if (status === 'limit') {
        setFailure(t('Já enviou o número máximo de versões por este link. Peça um novo a quem lho enviou.'));
        return;
      }
      if (status !== 'sent') { onChanged({ status }); return; }
      saveDraft(token, null);
      const updated = await fetchPublicQuoteRequest(token);
      setDraft(null);
      setAttachment(null);
      onChanged(updated);
      go('sent');
    } catch {
      setFailure(t('Não foi possível enviar. O que escreveu continua guardado: verifique a ligação à internet e tente novamente.'));
    } finally {
      setIsBusy(false);
    }
  };

  const download = async () => {
    setIsBusy(true);
    setFailure(null);
    try {
      await downloadQuoteRequest({ version: request.version, createdAt: request.created_at, content });
    } catch {
      setFailure(t('Não foi possível descarregar o PDF. Verifique a ligação à internet e tente novamente.'));
    } finally {
      setIsBusy(false);
    }
  };

  const total = draft ? draftTotal(draft, content) : 0;
  const missing = draft?.mode === 'lines'
    ? content.divisions.flatMap(d => d.sections.flatMap(s => s.items)).filter(i => !draft.lines[i.id]?.value.trim() && !draft.lines[i.id]?.excluded).length
    : 0;

  if (step === 'sent' && response) {
    return (
      <div ref={topRef} tabIndex={-1} className="qr-step">
        <QuoteSent token={token} request={request} response={response} onEdit={startForm} onShowRequest={() => go('request')} />
      </div>
    );
  }

  return (
    <div ref={topRef} tabIndex={-1} className="qr-step">
      <div className="qr-page__head">
        <span className="q-label">{step === 'request' ? t('Pedido de orçamento') : t('Proposta')}</span>
        <h1>{step === 'review' ? t('Confirme antes de enviar') : tc(content.title)}</h1>
        {step === 'request' && (
          <p>{t('Para {{name}}', { name: request.contractor_name })} · {longDate(request.created_at)} · {t('Versão')} {request.version}</p>
        )}
        {step === 'form' && isRenewed && <p className="qr-notice">{t('Partimos da sua proposta anterior. Falta o preço do que é novo ou mudou.')}</p>}
        {step === 'form' && <p>{t('Só quem lhe enviou o pedido vê a sua proposta.')}</p>}
        {step === 'review' && <p>{t('É isto que o cliente vai receber.')}</p>}

        {step === 'request' && (
          <>
            {request.is_replaced && <p className="qr-notice">{t('O cliente já fez uma versão mais recente deste pedido. Responda pelo link novo que ele lhe enviou.')}</p>}
            {isRenewed && <p className="qr-notice">{t('O cliente atualizou o pedido depois da sua proposta. O que não mudou já vai preenchido com os seus preços.')}</p>}
            {response && (
              <p className="qr-notice">{t('Enviou a sua proposta a {{date}}. Versão {{n}}.', { date: longDate(response.created_at), n: response.version })}</p>
            )}
            <div className="qr-page__actions">
              <button className="btn btn-primary" onClick={startForm}>
                {draft ? t('Continuar a proposta') : response ? t('Corrigir a proposta') : isRenewed ? t('Rever a proposta') : t('Responder com preço')}
              </button>
              {response && <button className="btn btn-secondary" onClick={() => go('sent')}>{t('Ver a proposta enviada')}</button>}
            </div>
            <p className="qr-page__pdf">
              {t('Prefere responder no ficheiro? Preencha os campos do PDF e devolva-o a quem lho enviou.')}{' '}
              <button type="button" className="qr-link" onClick={download} disabled={isBusy}>{t('Descarregar PDF')}</button>
            </p>
            {failure && <p className="qr-error" role="alert">{failure}</p>}
          </>
        )}
      </div>

      {step === 'request' && (
        <>
          <QuoteRequestContent content={content} />
          <p className="qr-hint">{t('Este link é válido até {{date}}.', { date: longDate(request.expires_at) })}</p>
          <button className="btn btn-primary" onClick={startForm}>
            {draft ? t('Continuar a proposta') : response ? t('Corrigir a proposta') : isRenewed ? t('Rever a proposta') : t('Responder com preço')}
          </button>
        </>
      )}

      {step === 'form' && draft && (
        <form onSubmit={review} noValidate>
          <QuoteResponseForm content={content} draft={draft} onChange={change} attachment={attachment} onAttachmentChange={changeAttachment} errors={errors} strict />
          <div className="qa-bar">
            <div>
              <span>{draft.vat === 'included' ? t('Total com IVA') : draft.vat === 'excluded' ? t('Total sem IVA') : t('Total')}</span>
              <strong>{euros(total)}</strong>
            </div>
            <button className="btn btn-primary">{t('Rever proposta')}</button>
            {errors.length > 0
              ? <p className="qr-error" role="alert">{t('Campos por corrigir: {{n}}', { n: errors.length })}</p>
              : <p>{isDraftSaved ? t('Rascunho guardado neste dispositivo.') : t('Este navegador não guarda rascunhos. Envie antes de fechar a página.')} {draft.mode === 'pdf' && t('O ficheiro só é enviado no fim.')}</p>}
            <button type="button" className="qr-link" onClick={() => go('request')}>{t('Ver pedido')}</button>
          </div>
        </form>
      )}

      {step === 'review' && draft && (
        <>
          {missing > 0 && <p className="qr-notice">{t('Linhas sem preço, que seguem como não incluídas: {{n}}', { n: missing })}</p>}
          <QuoteResponseSummary content={content} response={toResponseContent(draft, content)} attachment={draft.mode === 'pdf' && attachment?.name} />
          <div className="qr-page__actions">
            <button className="btn btn-primary" onClick={send} disabled={isBusy}>{isBusy ? t('A enviar…') : t('Enviar proposta')}</button>
            <button className="btn btn-secondary" onClick={() => go('form')} disabled={isBusy}>{t('Voltar e corrigir')}</button>
          </div>
          {failure && <p className="qr-error" role="alert">{failure}</p>}
        </>
      )}

    </div>
  );
}
