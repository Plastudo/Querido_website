import { useRef } from 'react';
import { useAuth } from '../../hooks/useAuth';
import type { PublicQuoteRequest, SubmittedResponse } from '../../types/quoteRequest';
import { t, tc } from '../../i18n';
import { longDate } from '../../utils/quoteRequest';
import { euros, vatDivisor } from '../../utils/quoteResponse';
import ContractorAccount from './ContractorAccount';
import QuoteResponseSummary from './QuoteResponseSummary';

interface Props {
  token: string;
  request: Extract<PublicQuoteRequest, { status: 'active' }>;
  response: SubmittedResponse;
  onEdit: () => void;
  onShowRequest: () => void;
}

const FEATURES = [
  { title: 'Todas as propostas num só sítio', text: 'O que propôs, por quanto e quando, sem procurar em mensagens e emails.' },
  { title: 'Corrija enquanto o pedido estiver aberto', text: 'Abre a proposta e envia uma versão nova, sem precisar de encontrar o link.' },
  { title: 'Clientes à procura de quem faça a obra', text: 'Estamos a preparar a ligação entre empreiteiros e clientes que querem fazer obras.', isSoon: true },
];

/** Depois de enviar: confirma e convida o empreiteiro a ficar com a proposta numa conta. */
export default function QuoteSent({ token, request, response, onEdit, onShowRequest }: Props) {
  const { user, isInitializing } = useAuth();
  const accountRef = useRef<HTMLDivElement>(null);
  const { content } = response;
  const total = euros(content.total / vatDivisor(content));
  const title = tc(request.content.title);

  return (
    <div className="qz">
      <section className="qz-done">
        <svg className="qz-check" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="24" cy="24" r="22" /><path d="M15 25l6.500 6.500L34 18" />
        </svg>
        <div>
          <h1>{t('Proposta enviada')}</h1>
          <p>{t('O cliente já a pode ver. Se precisar, pode corrigir neste link até {{date}}.', { date: longDate(request.expires_at) })}</p>
          <div className="qz-done__links">
            <button type="button" className="qr-link" onClick={onEdit}>{t('Corrigir a proposta')}</button>
            <button type="button" className="qr-link" onClick={onShowRequest}>{t('Ver pedido')}</button>
          </div>
        </div>
      </section>

      <section className="qz-join q-grid-bg--dark" aria-labelledby="qz-title">
        <div className="qz-pitch">
          <h2 id="qz-title">{t('Não perca o rasto a esta proposta')}</h2>
          <p>{t('Com uma conta de empreiteiro, esta proposta e as próximas ficam guardadas à sua espera.')}</p>
          {!user && !isInitializing && (
            <button type="button" className="btn btn-primary btn--full qz-jump" onClick={() => {
              const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
              accountRef.current?.scrollIntoView({ behavior: isStill ? 'auto' : 'smooth', block: 'start' });
              accountRef.current?.focus({ preventScroll: true });
            }}>{t('Criar conta ou entrar')}</button>
          )}

          <div className="qz-preview" aria-hidden="true">
            <strong>{t('Propostas enviadas')}</strong>
            <div className="qz-preview__row">
              <span>{title}<small>{t('Enviada a {{date}}', { date: longDate(response.created_at) })}</small></span>
              <b>{total}</b>
            </div>
            <div className="qz-preview__row qz-preview__row--next"><i /><i /></div>
            <div className="qz-preview__row qz-preview__row--next"><i /><i /></div>
          </div>
        </div>

        <div ref={accountRef} tabIndex={-1} className="qz-account">
          <ContractorAccount token={token} name={content.name} contact={content.contact} />
        </div>

        <ul className="qz-features">
          {FEATURES.map(f => (
            <li key={f.title}>
              <strong>{t(f.title)}{f.isSoon && <em>{t('Em breve')}</em>}</strong>
              <span>{t(f.text)}</span>
            </li>
          ))}
        </ul>
      </section>

      <details className="qz-summary">
        <summary>{t('Ver o que enviou')}</summary>
        <QuoteResponseSummary content={request.content} response={content} attachment={response.attachment_name} />
      </details>
    </div>
  );
}
