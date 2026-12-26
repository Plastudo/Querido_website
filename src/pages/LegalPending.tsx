import { Link } from 'react-router-dom';
import InfoPage from '../components/InfoPage';

export default function LegalPending({ title }: { title: string }) {
  return (
    <InfoPage
      label="Legal"
      title={title}
      intro="Estamos a preparar este documento. Será publicado nesta página."
    >
      <div className="info-page__actions">
        <Link to="/contacto" className="q-btn q-btn--ghost q-btn--lg">Tenho uma dúvida</Link>
      </div>
    </InfoPage>
  );
}
