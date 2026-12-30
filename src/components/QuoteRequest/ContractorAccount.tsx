import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { t } from '../../i18n';
import { fetchSavedStatus, saveContractorQuote, type SavedStatus } from '../../services/contractorQuoteService';
import { getPendingQuote, setPendingQuote } from '../../utils/pendingQuote';
import ForgotPasswordForm from '../auth/ForgotPasswordForm';
import LoginForm from '../auth/LoginForm';
import RegisterForm from '../auth/RegisterForm';

interface Props {
  token: string;
  name: string;
  contact?: string;
}

type Mode = 'register' | 'login' | 'forgot';

/** Criar conta ou entrar sem sair da página. A quem já é empreiteiro, a proposta fica guardada sozinha. */
export default function ContractorAccount({ token, name, contact = '' }: Props) {
  const { user, isInitializing, logout } = useAuth();
  const [mode, setMode] = useState<Mode>('register');
  const [status, setStatus] = useState<{ userId: string; value: SavedStatus | 'failed' } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const userId = user?.id;
  const isContractor = !!user?.isContractor;
  const saved = status && status.userId === userId ? status.value : null;

  const save = async (id: string) => {
    setIsSaving(true);
    try {
      setStatus({ userId: id, value: await saveContractorQuote(token) });
      setPendingQuote(null);
    } catch {
      setStatus({ userId: id, value: 'failed' });
    } finally {
      setIsSaving(false);
    }
  };

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const savesNow = isContractor || getPendingQuote() === token;
    (savesNow ? saveContractorQuote(token) : fetchSavedStatus(token)).then(
      value => {
        if (savesNow) setPendingQuote(null);
        if (active) setStatus({ userId, value });
      },
      () => { if (active) setStatus({ userId, value: 'failed' }); },
    );
    return () => { active = false; };
  }, [userId, isContractor, token]);

  if (isInitializing) return <div className="qz-card" />;

  if (user) {
    const text = {
      saved: [t('Está guardada na sua conta'), t('Encontra-a sempre em "Propostas enviadas", com as próximas que enviar com sessão iniciada.')],
      available: [t('Guardar na sua conta'), t('Tem sessão iniciada como {{email}}.', { email: user.email })],
      owner: [t('Este pedido é seu'), t('Está com a conta do cliente que fez o pedido ({{email}}). Para guardar a proposta, entre com a conta do empreiteiro.', { email: user.email })],
      taken: [t('Já está guardada noutra conta'), t('Entre com a conta em que a guardou. Está agora com {{email}}.', { email: user.email })],
      invalid: [t('Não foi possível guardar'), t('Este pedido já não está disponível.')],
      failed: [t('Não foi possível guardar'), t('A proposta foi enviada na mesma. Verifique a ligação à internet e tente novamente.')],
    }[saved ?? 'available'];

    return (
      <div className="qz-card" role="status">
        {!saved ? <p>{t('A carregar…')}</p> : (
          <>
            <h3>{text[0]}</h3>
            <p>{text[1]}</p>
            {saved === 'saved' && <Link to="/propostas-enviadas" className="btn btn-primary btn--full">{t('Ver as minhas propostas')}</Link>}
            {(saved === 'available' || saved === 'failed') && (
              <button type="button" className="btn btn-primary btn--full" disabled={isSaving} onClick={() => save(user.id)}>{isSaving ? t('A guardar…') : t('Guardar esta proposta')}</button>
            )}
            {saved !== 'saved' && <button type="button" className="qr-link" onClick={logout}>{t('Usar outra conta')}</button>}
          </>
        )}
      </div>
    );
  }

  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) ? contact : '';

  return (
    <div className="qz-card" onSubmit={() => setPendingQuote(token)}>
      <h3>{mode === 'register' ? t('Criar conta de empreiteiro') : mode === 'login' ? t('Entrar na sua conta') : t('Recuperar palavra-passe')}</h3>
      {mode === 'register' && <RegisterForm isContractor initialName={name} initialEmail={email} onSwitchToLogin={() => setMode('login')} />}
      {mode === 'login' && <LoginForm initialEmail={email} onSwitchToRegister={() => setMode('register')} onSwitchToForgot={() => setMode('forgot')} />}
      {mode === 'forgot' && <ForgotPasswordForm onSwitchToLogin={() => setMode('login')} />}
    </div>
  );
}
