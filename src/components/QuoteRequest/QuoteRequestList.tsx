import { useState } from 'react';
import type { QuoteLink, QuoteRequest } from '../../types/quoteRequest';
import { t, tc } from '../../i18n';
import { createQuoteLink, disableQuoteLink, markQuotePdfDownloaded, renewQuoteLinks } from '../../services/quoteRequestService';
import { downloadQuoteRequest } from '../../utils/downloadQuoteRequest';
import { linksToRenew, linkStatus, longDate, needsReminder, shortDate, type ShareReason } from '../../utils/quoteRequest';
import ShareLink from './ShareLink';

interface Props {
  requests: QuoteRequest[];
  onChanged: () => Promise<void>;
  onOpen: (request: QuoteRequest) => void;
}

export default function QuoteRequestList({ requests, onChanged, onOpen }: Props) {
  const [latest, ...older] = requests;
  return (
    <>
      <RequestCard key={latest.id} request={latest} isLatest renewable={linksToRenew(requests)} renewedThreads={older.flatMap(r => r.links.map(l => l.thread_id))} onChanged={onChanged} onOpen={onOpen} />
      {older.length > 0 && (
        <details className="qr-older">
          <summary>{t('Versões anteriores')} ({older.length})</summary>
          {older.map(r => <RequestCard key={r.id} request={r} onChanged={onChanged} onOpen={onOpen} />)}
        </details>
      )}
    </>
  );
}

const showWarning = (box: HTMLElement | null) => box?.scrollIntoView({ block: 'nearest' });

interface CardProps extends Omit<Props, 'requests'> {
  request: QuoteRequest;
  isLatest?: boolean;
  /** Links de versões anteriores que ainda não passaram para esta */
  renewable?: QuoteLink[];
  renewedThreads?: string[];
}

function RequestCard({ request, isLatest = false, renewable = [], renewedThreads = [], onChanged, onOpen }: CardProps) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const [contractor, setContractor] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmsPdf, setConfirmsPdf] = useState(false);
  const [sharedId, setSharedId] = useState<string | null>(null);

  const run = async (action: () => Promise<unknown>, message: string) => {
    setError(null);
    setIsBusy(true);
    try {
      await action();
      await onChanged();
    } catch {
      setError(message);
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contractor.trim()) { setError(t('Indique o nome do empreiteiro.')); return; }
    void run(async () => {
      setSharedId(await createQuoteLink(request.id, contractor.trim()));
      setContractor('');
    }, t('Não foi possível criar o link. Tente novamente.'));
  };

  const chosen = renewable.filter(l => !skipped.includes(l.thread_id));

  const handleRenew = () => run(
    () => renewQuoteLinks(request.id, chosen.map(l => l.thread_id)),
    t('Não foi possível criar os links. Tente novamente.'),
  );

  const handleDisable = (link: QuoteLink) => {
    if (!confirm(t('Desativar o link de "{{name}}"? Deixa de abrir e não pode ser reativado.', { name: link.contractor_name }))) return;
    void run(() => disableQuoteLink(link.id), t('Não foi possível desativar o link. Tente novamente.'));
  };

  const handlePdf = () => {
    setConfirmsPdf(false);
    void run(async () => {
      await downloadQuoteRequest({ version: request.version, createdAt: request.created_at, content: request.content });
      await markQuotePdfDownloaded(request.id).catch(() => {});
    }, t('Não foi possível descarregar o PDF. Verifique a ligação à internet e tente novamente.'));
  };

  return (
    <section className="qr-card" aria-label={`${t('Versão')} ${request.version}`}>
      <div className="qr-card__head">
        <div>
          <strong>{t('Versão')} {request.version}</strong>
          <span>{longDate(request.created_at)}</span>
        </div>
        <button type="button" className="qr-link" onClick={() => onOpen(request)}>{t('Ver pedido')}</button>
      </div>

      {request.links.length > 0 && (
        <ul className="qr-links">
          {request.links.map(link => (
            <LinkRow
              key={link.id}
              link={link}
              title={tc(request.content.title)}
              reason={needsReminder(link) ? 'reminder' : renewedThreads.includes(link.thread_id) ? 'update' : 'new'}
              isBusy={isBusy}
              isSharing={sharedId === link.id}
              onShare={() => setSharedId(id => (id === link.id ? null : link.id))}
              onDisable={() => handleDisable(link)}
            />
          ))}
        </ul>
      )}

      {renewable.length > 0 && (
        <fieldset className="qr-renew">
          <legend>{t('Já pediu orçamento a estes empreiteiros. A quem quer enviar esta versão?')}</legend>
          {renewable.map(l => (
            <label key={l.thread_id}>
              <input
                type="checkbox"
                checked={!skipped.includes(l.thread_id)}
                onChange={e => setSkipped(ids => (e.target.checked ? ids.filter(id => id !== l.thread_id) : [...ids, l.thread_id]))}
              />
              {l.contractor_name}
            </label>
          ))}
          <button type="button" className="btn btn-primary btn--sm" disabled={isBusy || chosen.length === 0} onClick={handleRenew}>
            {chosen.length === 0 ? t('Criar links') : chosen.length === 1 ? t('Criar 1 link') : t('Criar {{n}} links', { n: chosen.length })}
          </button>
          <p className="qr-hint">{t('A seguir, envie cada link por WhatsApp ou email. O link anterior continua a mostrar a versão antiga.')}</p>
        </fieldset>
      )}

      {isLatest && (
        <form className="qr-new" onSubmit={handleCreateLink}>
          <label className="qr-field">
            <span>{t('A que empreiteiro vai pedir orçamento?')}</span>
            <input type="text" value={contractor} maxLength={80} placeholder={t('Ex.: Construções Silva & Filhos')} onChange={e => setContractor(e.target.value)} />
          </label>
          <button className={`btn ${renewable.length > 0 ? 'btn-secondary' : 'btn-primary'} btn--sm`} disabled={isBusy}>{t('Criar link')}</button>
          <p className="qr-hint">{t('O nome serve para saber de quem é cada link. O empreiteiro não precisa de ter conta.')}</p>
        </form>
      )}

      {confirmsPdf ? (
        <div ref={showWarning} className="qr-warning" role="alert">
          <p>{t('Depois de enviado, um PDF não pode ser desativado nem atualizado. Se quiser controlar o acesso, envie um link.')}</p>
          <button type="button" className="btn btn-primary btn--sm" onClick={handlePdf}>{t('Descarregar mesmo assim')}</button>
          <button type="button" className="btn btn-secondary btn--sm" onClick={() => setConfirmsPdf(false)}>{t('Cancelar')}</button>
        </div>
      ) : (
        <div className="qr-pdf">
          <p>{t('Prefere enviar um ficheiro? O empreiteiro pode preencher os preços no próprio PDF e devolvê-lo.')}</p>
          <button type="button" className="qr-link" disabled={isBusy} onClick={() => setConfirmsPdf(true)}>{t('Descarregar PDF')}</button>
          {request.pdf_downloaded_at && <span>{t('Descarregado a {{date}}', { date: shortDate(request.pdf_downloaded_at) })}</span>}
        </div>
      )}

      {error && <p className="qr-error" role="alert">{error}</p>}
    </section>
  );
}

interface LinkRowProps {
  link: QuoteLink;
  title: string;
  reason: ShareReason;
  isBusy: boolean;
  isSharing: boolean;
  onShare: () => void;
  onDisable: () => void;
}

function LinkRow({ link, title, reason, isBusy, isSharing, onShare, onDisable }: LinkRowProps) {
  const status = linkStatus(link);
  const isActive = status !== 'disabled' && new Date(link.expires_at) > new Date();

  const statusText = {
    answered: () => t('Respondeu a {{date}}', { date: shortDate(link.responses.map(r => r.created_at).sort().at(-1)!) }),
    created: () => t('Por abrir · válido até {{date}}', { date: shortDate(link.expires_at) }),
    opened: () => t('Aberto a {{date}}', { date: shortDate(link.opened_at!) }),
    disabled: () => t('Desativado'),
    expired: () => t('Expirado a {{date}}', { date: shortDate(link.expires_at) }),
  }[status]();

  return (
    <li>
      <div>
        <strong>{link.contractor_name}</strong>
        <span className={`qr-status qr-status--${status}`}>{statusText}</span>
      </div>
      {isActive && (
        <div className="qr-links__actions">
          <button type="button" className="bw-pill" aria-expanded={isSharing} aria-label={t('Enviar o link de {{name}}', { name: link.contractor_name })} onClick={onShare}>{t('Enviar link')}</button>
          <button type="button" className="qr-link qr-link--danger" disabled={isBusy} aria-label={t('Desativar o link de {{name}}', { name: link.contractor_name })} onClick={onDisable}>{t('Desativar')}</button>
        </div>
      )}
      {isActive && isSharing && <ShareLink link={link} title={title} reason={reason} />}
    </li>
  );
}
