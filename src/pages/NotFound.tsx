import { Link } from 'react-router-dom';
import InfoPage from '../components/InfoPage';

export default function NotFound() {
  return (
    <InfoPage
      label="Erro 404"
      title="Esta página não existe."
      intro="O endereço pode estar errado ou a página ter mudado de sítio."
    >
      <div className="info-page__actions">
        <Link to="/" className="q-btn q-btn--lg">Voltar ao início</Link>
        <Link to="/contacto" className="q-btn q-btn--ghost q-btn--lg">Contactar</Link>
      </div>
    </InfoPage>
  );
}
