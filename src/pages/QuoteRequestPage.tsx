import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import DivisionSteps from '../components/QuoteRequest/DivisionSteps';
import QuoteRequestContent from '../components/QuoteRequest/QuoteRequestContent';
import QuoteResponseForm from '../components/QuoteRequest/QuoteResponseForm';
import QuoteResponseSummary from '../components/QuoteRequest/QuoteResponseSummary';
import QuoteSent from '../components/QuoteRequest/QuoteSent';
import i18n, { isEnglish, t, tc } from '../i18n';
import { fetchPublicQuoteRequest, markQuoteLinkOpened } from '../services/quoteRequestService';
import { submitQuoteResponse, type SubmitStatus } from '../services/quoteResponseService';
import type { PublicQuoteRequest } from '../types/quoteRequest';
import type { Attachment } from '../types/questionnaire';
import { downloadQuoteRequest } from '../utils/downloadQuoteRequest';
import { loadDraft, saveDraft } from '../utils/quoteDraft';
import { longDate, numberedDivisions } from '../utils/quoteRequest';
import { draftErrors, draftTotal, emptyDraft, errorPage, hasDivisionPages, renewedDraft, toDraft, toResponseContent, toResponseInput, type DraftError, type ResponseDraft } from '../utils/quoteResponse';
import { euros } from '../utils/numbers';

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
  const [attachment, setAttachment] = useState<File | Attachment | null>(null);
  const [errors, setErrors] = useState<DraftError[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [isChecked, setIsChecked] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const sentAttachment = response?.attachment_path
    ? { path: response.attachment_path, name: response.attachment_name ?? '' }
    : null;

  const isPaged = !!draft && hasDivisionPages(draft, content);
  const lastPage = content.divisions.length;

  const findErrors = (next: ResponseDraft, hasFile: boolean) => {
    const found = draftErrors(next, content, hasFile);
    return hasDivisionPages(next, content) && !isChecked
      ? found.filter(e => e.field !== 'prices' && page < lastPage && errorPage(e.field, next, content) === page)
      : found;
  };

  const goToPage = (next: number) => {
    setPage(next);
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ block: 'start' }));
  };

  const go = (next: Step) => {
    setFailure(null);
    setStep(next);
    window.scrollTo(0, 0);
    topRef.current?.focus({ preventScroll: true });
  };

  const change = (patch: Partial<ResponseDraft>) => {
    const next = { ...(draft ?? emptyDraft()), ...patch };
    setDraft(next);
    setIsDraftSaved(saveDraft(token, next));
    if (errors.length > 0) setErrors(findErrors(next, !!attachment));
  };

  const changeAttachment = (file: File | null) => {
    setAttachment(file);
    if (errors.length > 0 && draft) setErrors(findErrors(draft, !!file));
  };

  const startForm = () => {
    if (!draft) setDraft(response ? toDraft(response.content, content, !!sentAttachment) : previous ? renewedDraft(previous, content) : { ...emptyDraft(), mode: 'lines' });
    if (!attachment) setAttachment(sentAttachment);
    go('form');
  };

  const review = (e: React.FormEvent) => {
    e.preventDefault();
    const isLast = !isPaged || page === lastPage;
    const found = isLast ? draftErrors(draft!, content, !!attachment) : findErrors(draft!, !!attachment);
    setErrors(found);
    if (found.length === 0) {
      if (isLast) go('review'); else goToPage(page + 1);
      return;
    }
    if (isLast) setIsChecked(true);
    if (isPaged) setPage(errorPage(found[0].field, draft!, content));
    requestAnimationFrame(() => showError(found[0].field));
  };

  const showError = (field: string) => {
    const target = document.querySelector<HTMLElement>(`[data-field="${CSS.escape(field)}"]`);
    requestAnimationFrame(() => (target?.querySelector('.qr-error') ?? target)?.scrollIntoView({ block: 'center' }));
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

  const { name: client } = content.context;
  const heading = client ? t('Recebeu um pedido de orçamento de {{name}}', { name: client.length <= 18 ? client.replace(/ /g, '\u00a0') : client }) : t('Recebeu um pedido de orçamento');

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
        {step !== 'request' && <span className="q-label">{t('Proposta')}</span>}
        <h1>{step === 'request' ? heading : step === 'review' ? t('Confirme antes de enviar') : tc(content.title)}</h1>
        {step === 'request' && <strong className="qr-page__work">{tc(content.title)}</strong>}
        {step === 'request' && (
          <p>{t('Responda até {{date}}', { date: longDate(request.expires_at) })}{request.version > 1 && ` · ${t('Versão')} ${request.version}`}</p>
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
            {response && <button className="btn btn-secondary" onClick={() => go('sent')}>{t('Ver a proposta enviada')}</button>}
          </>
        )}
      </div>

      {step === 'request' && (
        <>
          <QuoteRequestContent content={content} />
          <p className="qr-page__pdf">
            {t('Prefere responder no ficheiro? Preencha os campos do PDF e devolva-o a quem lho enviou.')}{' '}
            <button type="button" className="qr-link" onClick={download} disabled={isBusy}>{t('Descarregar PDF')}</button>
            </p>
            {failure && <p className="qr-error" role="alert">{failure}</p>}
          <div className="qr-bar">
            <button className="btn btn-primary btn--full" onClick={startForm}>
              {response ? t('Corrigir a proposta') : isRenewed ? t('Rever a proposta') : t('Dar orçamento')}
            </button>
          </div>
        </>
      )}

      {step === 'form' && draft && (
        <form ref={formRef} className="qa-form" onSubmit={review} noValidate>
          <QuoteResponseForm content={content} draft={draft} onChange={change} attachment={attachment} onAttachmentChange={changeAttachment} errors={errors} strict page={isPaged ? page : undefined} steps={isPaged && <DivisionSteps content={content} draft={draft} page={page} onChange={goToPage} />} />
          <div className="qr-bar qr-bar--total">
            <div>
              <span className={errors.length > 0 ? 'qr-bar__missing' : undefined} role="status">{errors.length === 1 ? t('Falta 1 campo') : errors.length > 1 ? t('Faltam {{n}} campos', { n: errors.length }) : draft.vat === 'included' ? t('Total com IVA') : draft.vat === 'excluded' ? t('Total sem IVA') : t('Total')}</span>
              <strong>{euros(total)}</strong>
            </div>
            {isPaged && page < lastPage
              ? <button className="btn btn-primary qr-bar__next"><span>{t('Seguinte')}</span><small>{numberedDivisions(content)[page + 1]?.title ?? t('IVA e condições')}</small></button>
              : <button className="btn btn-primary">{t('Rever proposta')}</button>}
          </div>
          <div className="qa-foot">
            <p>{isDraftSaved ? t('Rascunho guardado neste dispositivo.') : t('Este navegador não guarda rascunhos. Envie antes de fechar a página.')} {draft.mode === 'pdf' && t('O ficheiro só é enviado no fim.')}</p>
            <button type="button" className="qr-link" onClick={() => go('request')}>{t('Ver pedido')}</button>
          </div>
        </form>
      )}

      {step === 'review' && draft && (
        <>
          {missing > 0 && <p className="qr-notice">{t('Linhas sem preço, que seguem como não incluídas: {{n}}', { n: missing })}</p>}
          <QuoteResponseSummary content={content} response={toResponseContent(draft, content)} attachment={draft.mode === 'pdf' && attachment?.name} />
          <div className="qr-bar qr-bar--send">
            {failure && <p className="qr-error" role="alert">{failure}</p>}
            <button className="qr-link" onClick={() => go('form')} disabled={isBusy}>{t('Voltar e corrigir')}</button>
            <button className="btn btn-primary" onClick={send} disabled={isBusy}>{isBusy ? t('A enviar…') : t('Enviar proposta')}</button>
          </div>
        </>
      )}

    </div>
  );
}
