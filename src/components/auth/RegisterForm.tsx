import { useState, type FormEvent } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { ConfirmEmailError } from '../../services/authService';
import { t } from '../../i18n';

interface Props {
  onSwitchToLogin: () => void;
  initialName?: string;
  initialEmail?: string;
  /** Um empreiteiro pode registar-se com o nome da empresa */
  isContractor?: boolean;
}

export default function RegisterForm({ onSwitchToLogin, initialName = '', initialEmail = '', isContractor = false }: Props) {
  const { register } = useAuth();

  const [name, setName]           = useState(initialName);
  const [email, setEmail]         = useState(initialEmail);
  const [password, setPassword]   = useState('');
  const [confirm, setConfirm]     = useState('');
  const [terms, setTerms]         = useState(false);
  const [error, setError]         = useState('');
  const [loading, setLoading]     = useState(false);
  const [confirmsEmail, setConfirmsEmail] = useState(false);

  // ── Força da password ─────────────────────────────────────────────────────

  function passwordStrength(pw: string): 0 | 1 | 2 | 3 {
    if (!pw) return 0;
    let score = 0;
    if (pw.length >= 8) score++;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
    if (/[0-9]/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score++;
    return score as 0 | 1 | 2 | 3;
  }

  const strength = passwordStrength(password);
  const strengthLabels = ['', t('Fraca'), t('Razoável'), t('Forte')];
  const strengthColors = ['', 'var(--danger)', 'rgb(155, 122, 31)', 'rgb(63, 111, 98)'];

  // ── Validação cliente ─────────────────────────────────────────────────────

  function validate(): string | null {
    if (!name.trim()) return isContractor ? t('Indique o nome ou a empresa.') : t('Introduza o seu nome completo.');
    if (!email.trim()) return t('Introduza o seu email.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return t('Formato de email inválido.');
    if (password.length < 8) return t('A palavra-passe deve ter pelo menos 8 caracteres.');
    if (password !== confirm) return t('As palavras-passe não coincidem.');
    if (!terms) return t('Deve aceitar os Termos e Condições.');
    return null;
  }

  // ── Submit ────────────────────────────────────────────────────────────────

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const msg = validate();
    if (msg) { setError(msg); return; }
    setLoading(true);
    try {
      await register(name.trim(), email.trim(), password);
    } catch (err) {
      if (err instanceof ConfirmEmailError) { setConfirmsEmail(true); return; }
      setError(err instanceof Error ? err.message : t('Erro ao criar conta.'));
    } finally {
      setLoading(false);
    }
  }

  if (confirmsEmail) {
    return (
      <div role="status">
        <div className="form-success">
          <span>
            <strong>{t('Falta confirmar o email.')}</strong> {t('Abra a mensagem que enviámos para {{email}} e carregue no link para ativar a conta. Veja também na pasta de spam.', { email: email.trim() })}
          </span>
        </div>
        <button type="button" className="btn btn-secondary btn--full" onClick={onSwitchToLogin}>{t('Já confirmei, entrar')}</button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label={t('Formulário de registo')}>

      {error && (
        <div className="form-error" role="alert">
          <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }}>
            <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          {error}
        </div>
      )}

      <div className="form-field">
        <label htmlFor="reg-name" className="form-label">{isContractor ? t('Nome ou empresa') : t('Nome completo')}</label>
        <input
          id="reg-name"
          type="text"
          className="form-input"
          placeholder="Maria Silva"
          autoComplete="name"
          value={name}
          onChange={e => setName(e.target.value)}
          disabled={loading}
          required
        />
      </div>

      <div className="form-field">
        <label htmlFor="reg-email" className="form-label">Email</label>
        <input
          id="reg-email"
          type="email"
          className="form-input"
          placeholder={t('o.seu@email.com')}
          autoComplete="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          disabled={loading}
          required
        />
      </div>

      <div className="form-field">
        <label htmlFor="reg-password" className="form-label">{t('Palavra-passe')}</label>
        <input
          id="reg-password"
          type="password"
          className="form-input"
          placeholder={t('Mínimo 8 caracteres')}
          autoComplete="new-password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          disabled={loading}
          required
        />
        {password.length > 0 && (
          <div style={{ marginTop: 6 }}>
            <div style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
              {[1, 2, 3].map(i => (
                <div
                  key={i}
                  style={{
                    flex: 1,
                    height: 3,
                    borderRadius: 2,
                    background: strength >= i ? strengthColors[strength] : 'var(--color-border-subtle)',
                    transition: 'background var(--transition-base)',
                  }}
                />
              ))}
            </div>
            <span style={{ fontSize: 12, color: strengthColors[strength] }}>
              {strengthLabels[strength]}
            </span>
          </div>
        )}
      </div>

      <div className="form-field">
        <label htmlFor="reg-confirm" className="form-label">{t('Confirmar palavra-passe')}</label>
        <input
          id="reg-confirm"
          type="password"
          className="form-input"
          placeholder="••••••••"
          autoComplete="new-password"
          value={confirm}
          onChange={e => setConfirm(e.target.value)}
          disabled={loading}
          required
        />
        {confirm.length > 0 && password !== confirm && (
          <span className="form-field-error">{t('As palavras-passe não coincidem.')}</span>
        )}
      </div>

      <label className="form-checkbox" style={{ marginBottom: 'var(--space-6)' }}>
        <input
          type="checkbox"
          checked={terms}
          onChange={e => setTerms(e.target.checked)}
          disabled={loading}
          aria-required="true"
        />
        <span>
          {t('Li e aceito os')}{' '}
          <a href="/termos" target="_blank" rel="noopener noreferrer" className="auth-link-btn" style={{ textDecoration: 'underline' }}>
            {t('Termos e Condições')}
          </a>{' '}
          {t('e a')}{' '}
          <a href="/privacidade" target="_blank" rel="noopener noreferrer" className="auth-link-btn" style={{ textDecoration: 'underline' }}>
            {t('Política de Privacidade')}
          </a>
          .
        </span>
      </label>

      <button
        type="submit"
        className="btn btn-primary btn--full"
        disabled={loading}
        aria-busy={loading}
      >
        {loading ? <span className="btn-spinner" aria-hidden="true" /> : null}
        {loading ? t('A criar conta…') : t('Criar conta')}
      </button>

      <p className="auth-modal__switch">
        {t('Já tem conta?')}{' '}
        <button type="button" onClick={onSwitchToLogin}>
          {t('Iniciar sessão')}
        </button>
      </p>
    </form>
  );
}
