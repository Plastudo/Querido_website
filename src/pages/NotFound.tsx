import { Link } from 'react-router-dom';
import InfoPage from '../components/InfoPage';
import { t } from '../i18n';

export default function NotFound() {
  return (
    <InfoPage
      label={t('Erro 404')}
      title={t('Esta página não existe.')}
      intro={t('O endereço pode estar errado ou a página ter mudado de sítio.')}
    >
      <div className="info-page__actions">
        <Link to="/" className="q-btn">{t('Voltar ao início')}</Link>
        <Link to="/contacto" className="q-btn q-btn--ghost">{t('Contactar')}</Link>
      </div>
    </InfoPage>
  );
}
