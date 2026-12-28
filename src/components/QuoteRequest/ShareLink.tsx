import { useEffect, useRef, useState } from 'react';
import type { QuoteLink } from '../../types/quoteRequest';
import { t } from '../../i18n';
import { quoteLinkUrl, shareTargets } from '../../utils/quoteRequest';

const ICONS = {
  whatsapp: <><path d="M3.5 20.5l1.3-4.4a8.4 8.4 0 1 1 3.2 3.1z" /><path d="M9 8.4c-.6 3.4 3.2 7 6.500 6.400l.6-1.700-2.100-1.100-.9 1c-1.300-.5-2.200-1.400-2.700-2.700l1-.9L10.400 7.800z" /></>,
  email: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3.500 7l8.500 6 8.500-6" /></>,
  sms: <path d="M4 5h16v11H11l-4.500 3.500V16H4z" />,
  copy: <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M15 5.500V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h.5" /></>,
  more: <><path d="M12 15V3.500M8 7l4-3.500L16 7" /><path d="M6 11H5v9h14v-9h-1" /></>,
};

const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>
);

/** Formas de fazer chegar o link ao empreiteiro, com a mensagem já escrita. */
export default function ShareLink({ link, title }: { link: QuoteLink; title: string }) {
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const url = quoteLinkUrl(link.token);
  const { message, whatsapp, email, sms } = shareTargets(link, title);

  useEffect(() => { ref.current?.scrollIntoView({ block: 'nearest' }); }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      prompt(t('Copie o link:'), url);
    }
  };

  return (
    <div ref={ref} className="qr-share" role="group" aria-label={t('Enviar o link de {{name}}', { name: link.contractor_name })}>
      <div className="qr-share__options">
        <a href={whatsapp} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" />WhatsApp</a>
        <a href={email}><Icon name="email" />Email</a>
        <a href={sms}><Icon name="sms" />SMS</a>
        <button type="button" onClick={copy}><Icon name="copy" /><span aria-live="polite">{copied ? t('Copiado') : t('Copiar link')}</span></button>
        {'share' in navigator && (
          <button type="button" onClick={() => { navigator.share({ title: t('Pedido de orçamento'), text: message }).catch(() => {}); }}><Icon name="more" />{t('Mais opções')}</button>
        )}
      </div>
      <p><strong>{t('Mensagem que vai preenchida')}</strong>{message}</p>
    </div>
  );
}
