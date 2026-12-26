import { Link } from 'react-router-dom';
import InfoPage from '../components/InfoPage';
import { t } from '../i18n';

export default function LegalPending({ title }: { title: string }) {
  return (
    <InfoPage
      label={t('Legal')}
      title={title}
      intro={t('Estamos a preparar este documento. Será publicado nesta página.')}
    >
      <div className="info-page__actions">
        <Link to="/contacto" className="q-btn q-btn--ghost">{t('Tenho uma dúvida')}</Link>
      </div>
    </InfoPage>
  );
}
