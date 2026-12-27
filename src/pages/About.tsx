import { Link } from 'react-router-dom';
import InfoPage from '../components/InfoPage';
import { t } from '../i18n';

const POINTS = [
  {
    title: 'O que fazemos',
    text: 'Ajudamos a decompor uma remodelação em partes que se percebem: divisão a divisão, alínea a alínea, com materiais e mão de obra separados.',
  },
  {
    title: 'Como fazemos',
    text: 'Responda a perguntas simples sobre a sua casa e veja o valor mudar a cada resposta. No fim, pode ajustar quantidades e preços e descarregar o orçamento em PDF.',
  },
  {
    title: 'O que não fazemos',
    text: 'Não prometemos um preço final. Os valores são estimativas, que servem para preparar a obra e comparar propostas de empreiteiros com mais informação.',
  },
];

export default function About() {
  return (
    <InfoPage
      label={t('Sobre')}
      title={t('Números claros antes de começar a obra.')}
      intro={t('Trazemos o know-how de profissionais da área para o ajudar a decompor a sua obra e a tomar decisões informadas.')}
    >
      <div className="info-page__points">
        {POINTS.map(p => (
          <section key={p.title}>
            <h2>{t(p.title)}</h2>
            <p>{t(p.text)}</p>
          </section>
        ))}
      </div>
      <div className="info-page__actions">
        <Link to="/#divisoes" className="q-btn">{t('Criar orçamento')} <span className="q-btn__arrow">→</span></Link>
        <Link to="/contacto" className="q-btn q-btn--ghost">{t('Contactar')}</Link>
      </div>
    </InfoPage>
  );
}
