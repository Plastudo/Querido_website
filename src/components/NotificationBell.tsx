import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useNotifications } from '../hooks/useNotifications';
import { t } from '../i18n';
import type { Notification } from '../types/notification';
import { notificationText, timeAgo } from '../utils/notifications';

export default function NotificationBell({ isContractor }: { isContractor: boolean }) {
  const { notifications, refresh, markRead } = useNotifications();
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const unread = notifications.filter(n => !n.is_read).map(n => n.key);

  useEffect(() => { refresh(); }, [location.pathname, refresh]);

  useEffect(() => {
    if (!isOpen) return;
    const closeOutside = (e: Event) => { if (!rootRef.current?.contains(e.target as Node)) setIsOpen(false); };
    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setIsOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  const open = (n: Notification) => {
    markRead([n.key]);
    setIsOpen(false);
    if (n.kind === 'closed') { navigate('/propostas-enviadas'); return; }
    if (n.kind === 'version' || n.kind === 'closing') { navigate(`/pedido/${n.token}`); return; }

    const view = n.kind === 'response' || (n.kind === 'reminder' && n.via === 'pdf') ? 'proposals' : 'requests';
    // Se a obra já está aberta, mantém-na como está para não perder alterações por guardar
    const isHere = location.pathname === '/orcamento/obra' && location.state?.savedBudgetId === n.budget_id;
    navigate('/orcamento/obra', {
      replace: isHere,
      state: { ...(isHere && location.state), savedBudgetId: n.budget_id, view, viewId: (location.state?.viewId ?? 0) + 1 },
    });
  };

  return (
    <div ref={rootRef} className="nt">
      <button
        ref={buttonRef}
        type="button"
        className="nt-bell"
        aria-expanded={isOpen}
        aria-label={unread.length > 0 ? t('Notificações, {{n}} por ler', { n: unread.length }) : t('Notificações')}
        onClick={() => { if (!isOpen) refresh(); setIsOpen(!isOpen); }}
      >
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 9a6 6 0 0 0-12 0c0 6-2.500 7-2.500 7h17S18 15 18 9" /><path d="M10 20a2.200 2.200 0 0 0 4 0" />
        </svg>
        {unread.length > 0 && <span aria-hidden="true">{unread.length}</span>}
      </button>

      {isOpen && (
        <section className="nt-panel" aria-label={t('Notificações')}>
          <div className="nt-head">
            <h2>{t('Notificações')}</h2>
            {unread.length > 0 && <button type="button" className="qr-link" onClick={() => markRead(unread)}>{t('Marcar tudo como lido')}</button>}
          </div>
          {notifications.length === 0 ? (
            <p className="nt-empty">
              <strong>{t('Sem notificações')}</strong>
              {isContractor
                ? t('Avisamos aqui quando um cliente atualizar ou fechar um pedido a que respondeu.')
                : t('Avisamos aqui quando um empreiteiro abrir o pedido ou enviar uma proposta.')}
            </p>
          ) : (
            <ul>
              {notifications.map(n => {
                const { heading, detail, action } = notificationText(n);
                return (
                  <li key={n.key}>
                    <button type="button" className={n.is_read ? '' : 'is-new'} onClick={() => open(n)}>
                      <strong>{!n.is_read && <span className="sr-only">{t('Por ler:')} </span>}{heading}</strong>
                      <span>{detail}</span>
                      <time dateTime={n.at}>{timeAgo(n.at)}</time>
                      {action && <span className="bw-pill">{action}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
