import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProjectDivision } from '../../types';
import type { QuoteContent, QuoteContext, QuoteDivision, QuoteRequest } from '../../types/quoteRequest';
import { t } from '../../i18n';
import { createQuoteRequest, fetchQuoteRequests, previewQuoteRequest } from '../../services/quoteRequestService';
import { matchesSaved } from '../../utils/quoteRequest';
import QuoteRequestContent from './QuoteRequestContent';
import QuoteRequestForm from './QuoteRequestForm';
import QuoteRequestList from './QuoteRequestList';

type Step = 'list' | 'form' | 'review' | 'view';

interface Props {
  budgetId?: string;
  title: string;
  divisions: ProjectDivision[];
  hasPendingChanges: boolean;
  /** Grava a obra; devolve false se não conseguir */
  onSave: () => Promise<boolean>;
  onClose: () => void;
}

export default function QuoteRequestDialog({ budgetId, title: defaultTitle, divisions, hasPendingChanges, onSave, onClose }: Props) {
  const [step, setStep] = useState<Step>('list');
  const [requests, setRequests] = useState<QuoteRequest[]>([]);
  /** O que está gravado, já sem preços; null enquanto carrega */
  const [saved, setSaved] = useState<QuoteDivision[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState(defaultTitle);
  const [context, setContext] = useState<QuoteContext>({});
  const [viewed, setViewed] = useState<QuoteRequest | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const load = useCallback((id: string) =>
    Promise.all([fetchQuoteRequests(id), previewQuoteRequest(id)]).then(([list, current]) => {
      setRequests(list);
      setSaved(current);
      return list;
    }), []);

  const startForm = (from?: QuoteRequest) => {
    if (from) {
      setTitle(from.content.title);
      setContext(from.content.context);
    }
    setError(null);
    setStep('form');
  };

  useEffect(() => {
    if (!budgetId) return;
    load(budgetId).then(list => { if (list.length === 0) setStep('form'); }, () => setFailed(true));
  }, [budgetId, load]);

  useEffect(() => { boxRef.current?.focus(); }, []);
  useEffect(() => { bodyRef.current?.scrollTo(0, 0); }, [step]);

  useEffect(() => {
    const closeOnEscape = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  const needsSave = !budgetId || hasPendingChanges || (saved !== null && !matchesSaved(divisions, saved));
  const isLoading = !needsSave && saved === null && !failed;
  const [latest] = requests;
  const isOutdated = !!latest && saved !== null && JSON.stringify(latest.content.divisions) !== JSON.stringify(saved);
  const draft: QuoteContent = { title: title.trim(), context, divisions: saved ?? [] };

  const handleSave = async () => {
    setIsBusy(true);
    setError(null);
    try {
      if (!await onSave()) { setError(t('Não foi possível guardar a obra. Tente novamente.')); return; }
      if (budgetId) await load(budgetId);
    } catch {
      setFailed(true);
    } finally {
      setIsBusy(false);
    }
  };

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setError(t('Indique o título do pedido.')); return; }
    if (!saved?.length) { setError(t('A obra não tem trabalhos para pedir.')); return; }
    setError(null);
    setStep('review');
  };

  const handleCreate = async () => {
    setIsBusy(true);
    setError(null);
    try {
      await createQuoteRequest(budgetId!, title.trim(), context);
      await load(budgetId!);
      setStep('list');
    } catch {
      setError(t('Não foi possível criar o pedido. Tente novamente.'));
    } finally {
      setIsBusy(false);
    }
  };

  const [heading, intro] = needsSave
    ? [t('Guarde a obra primeiro'), t('O pedido é feito a partir da obra guardada, e há alterações por guardar.')]
    : {
      list: [t('Pedir orçamentos'), t('Crie um link para cada empreiteiro a quem quer pedir orçamento, ou descarregue um PDF que ele pode preencher. Os seus preços nunca aparecem.')],
      form: [t('Pedir orçamentos'), t('Dê algum contexto aos empreiteiros. No passo seguinte vê exatamente o que eles vão receber.')],
      review: [t('Rever o pedido'), t('É isto que o empreiteiro vê. Os preços e o seu orçamento-alvo não são enviados.')],
      view: [viewed?.content.title ?? '', t('Versão {{n}} do pedido, tal como o empreiteiro a vê.', { n: viewed?.version ?? 0 })],
    }[step];

  return (
    <div role="presentation" className="cf qr" onClick={e => { if (e.target === e.currentTarget && step !== 'form') onClose(); }}>
      <div ref={boxRef} role="dialog" aria-modal="true" aria-labelledby="qr-title" tabIndex={-1} className="cf__box">
        <div className="cf__head">
          <h2 id="qr-title">{heading}</h2>
          <p>{intro}</p>
        </div>

        <div ref={bodyRef} className="cf__body">
          {failed && <p className="qr-error" role="alert">{t('Não foi possível carregar os pedidos. Feche e tente novamente.')}</p>}
          {isLoading && <p className="qr-hint">{t('A carregar…')}</p>}
          {!needsSave && !isLoading && !failed && (
            <>
              {step === 'list' && latest && (
                <>
                  {isOutdated && (
                    <div className="qr-warning">
                      <p>{t('A obra mudou desde este pedido. Os empreiteiros continuam a ver a versão {{n}}.', { n: latest.version })}</p>
                      <button type="button" className="btn btn-primary btn--sm" onClick={() => startForm(latest)}>{t('Criar nova versão')}</button>
                    </div>
                  )}
                  <QuoteRequestList
                    requests={requests}
                    onChanged={async () => { await load(budgetId!); }}
                    onOpen={r => { setViewed(r); setStep('view'); }}
                  />
                </>
              )}
              {step === 'form' && (
                <form id="qr-form" onSubmit={handleReview} noValidate>
                  <QuoteRequestForm title={title} context={context} onTitleChange={value => { setTitle(value); setError(null); }} onContextChange={setContext} />
                </form>
              )}
              {step === 'review' && <><h3 className="qr-heading">{draft.title}</h3><QuoteRequestContent content={draft} /></>}
              {step === 'view' && viewed && <QuoteRequestContent content={viewed.content} />}
            </>
          )}
        </div>

        <div className="cf__foot qr-foot">
          {error && <p className="qr-error" role="alert">{error}</p>}
          {needsSave ? (
            <>
              <button type="button" className="btn btn-secondary" onClick={onClose}>{t('Cancelar')}</button>
              <button type="button" className="btn btn-primary" disabled={isBusy} onClick={handleSave}>{isBusy ? t('A guardar…') : t('Guardar e continuar')}</button>
            </>
          ) : step === 'form' ? (
            <>
              <button type="button" className="btn btn-secondary" onClick={() => (latest ? setStep('list') : onClose())}>{latest ? t('Voltar') : t('Cancelar')}</button>
              <button form="qr-form" className="btn btn-primary" disabled={isLoading || failed}>{t('Rever pedido')}</button>
            </>
          ) : step === 'review' ? (
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setStep('form')}>{t('Voltar')}</button>
              <button type="button" className="btn btn-primary" disabled={isBusy} onClick={handleCreate}>{isBusy ? t('A criar…') : t('Criar pedido')}</button>
            </>
          ) : step === 'view' ? (
            <button type="button" className="btn btn-secondary" onClick={() => setStep('list')}>{t('Voltar')}</button>
          ) : (
            <>
              {latest && !isOutdated && <button type="button" className="qr-link" onClick={() => startForm(latest)}>{t('Alterar o contexto')}</button>}
              <button type="button" className="btn btn-secondary" onClick={onClose}>{t('Fechar')}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
