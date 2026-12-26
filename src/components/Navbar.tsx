import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import i18n, { isEnglish, t } from '../i18n';
import { useAuth } from '../context/AuthContext';
import { useAdmin } from '../hooks/useAdmin';
import { getSavedBudgets } from '../utils/storage';

export default function Navbar() {
  const toggleLang = () => i18n.changeLanguage(isEnglish() ? 'pt' : 'en');

  const { user, isAuthenticated, logout, openAuthModal } = useAuth();
  const { isAdmin } = useAdmin();

  const [count, setCount] = useState(() => getSavedBudgets().length);

  useEffect(() => {
    const refresh = () => setCount(getSavedBudgets().length);
    window.addEventListener('querido:budgets-updated', refresh);
    window.addEventListener('storage', refresh); // sincroniza entre tabs
    return () => {
      window.removeEventListener('querido:budgets-updated', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  // Iniciais do nome para o avatar
  const initials = user
    ? user.name.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase()
    : '';

  return (
    <nav className="navbar">
      <Link to="/" className="navbar__logo">
        Pato
        <span className="navbar__mark" />
        Bravo
      </Link>

      <div className="navbar__actions">
        {isAdmin && (
          <Link
            to="/admin"
            aria-label="Admin"
            className="btn btn-ghost btn--sm"
            style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12.5, opacity: 0.7 }}
          >
            <svg width="13" height="13" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
            </svg>
            <span className="navbar__wide">Admin</span>
          </Link>
        )}

        {isAuthenticated ? (
          <Link
            to="/area-cliente"
            className="btn btn-ghost btn--sm"
            style={{ display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <svg className="navbar__folder" width="15" height="15" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
            </svg>
            <span className="navbar__wide">{t('Os meus orçamentos')}</span>
            <span className="navbar__narrow">{t('Orçamentos')}</span>
            {count > 0 && (
              <span className="navbar__count" style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                minWidth: 18, height: 18, borderRadius: 'var(--radius-sm)',
                background: 'var(--color-primary)',
                color: '#fff',
                fontSize: 10, fontWeight: 700,
                padding: '0 4px',
              }}>
                {count}
              </span>
            )}
          </Link>
        ) : null}

        {isAuthenticated ? (
          <UserMenu name={user!.name} initials={initials} onLogout={logout} />
        ) : (
          <button
            className="btn btn-secondary btn--sm"
            onClick={() => openAuthModal('login')}
          >
            {t('Entrar')}
          </button>
        )}

        <button className="btn btn-ghost btn--sm" onClick={toggleLang} aria-label={isEnglish() ? 'Mudar para português' : 'Switch to English'}>
          {isEnglish() ? 'PT' : 'EN'}
        </button>
      </div>
    </nav>
  );
}

function UserMenu({ name, initials, onLogout }: { name: string; initials: string; onLogout: () => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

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

  return (
    <div ref={rootRef} className="navbar__account">
      <button
        ref={buttonRef}
        type="button"
        className="navbar__user"
        aria-expanded={isOpen}
        aria-label={t('Conta de {{name}}', { name })}
        onClick={() => setIsOpen(open => !open)}
      >
        <span className="navbar__avatar" aria-hidden="true">{initials}</span>
        <span className="navbar__name">{name.split(' ')[0]}</span>
        <svg className="navbar__chevron" width="12" height="12" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {isOpen && (
        <div className="navbar__menu">
          <span>{name}</span>
          <button type="button" onClick={onLogout}>{t('Sair')}</button>
        </div>
      )}
    </div>
  );
}
