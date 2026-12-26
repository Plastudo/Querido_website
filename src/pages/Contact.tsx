import { useState } from 'react';
import InfoPage from '../components/InfoPage';
import { submitLead } from '../services/leadService';

export default function Contact() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const isSending = status === 'sending';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setStatus('sending');
    try {
      await submitLead({ email: email.trim(), message: message.trim(), source: 'contacto' });
      setStatus('sent');
    } catch {
      setStatus('error');
    }
  };

  return (
    <InfoPage
      label="Contacto"
      title="Fale connosco."
      intro="Tem uma dúvida sobre o seu orçamento ou uma sugestão? Escreva-nos e respondemos para o seu email."
    >
      {status === 'sent' ? (
        <div className="form-success info-page__form" role="status">Mensagem enviada. Obrigado pelo seu contacto.</div>
      ) : (
        <form className="info-page__form" onSubmit={handleSubmit}>
          {status === 'error' && (
            <div className="form-error" role="alert" style={{ marginBottom: 16 }}>
              Não foi possível enviar a mensagem. Tente novamente.
            </div>
          )}
          <div className="form-field">
            <label className="form-label" htmlFor="contact-email">O seu email</label>
            <input
              id="contact-email"
              type="email"
              className="form-input"
              placeholder="o.seu@email.com"
              autoComplete="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              disabled={isSending}
              required
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="contact-message">Mensagem</label>
            <textarea
              id="contact-message"
              className="form-textarea"
              rows={6}
              value={message}
              onChange={e => setMessage(e.target.value)}
              disabled={isSending}
              required
            />
          </div>
          <button type="submit" className="q-btn q-btn--lg" disabled={isSending}>
            {isSending ? 'A enviar…' : 'Enviar mensagem'}
          </button>
        </form>
      )}
    </InfoPage>
  );
}
