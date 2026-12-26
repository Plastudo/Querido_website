import { Link } from 'react-router-dom';
import { t } from '../i18n';

const COLUMNS = [
  {
    title: 'Produto',
    links: [
      { to: '/#como', label: 'Como funciona' },
      { to: '/#divisoes', label: 'Divisões' },
      { to: '/#porque', label: 'Porquê o Pato + Bravo' },
    ],
  },
  {
    title: 'Empresa',
    links: [
      { to: '/sobre', label: 'Sobre' },
      { to: '/contacto', label: 'Contacto' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { to: '/termos', label: 'Termos' },
      { to: '/privacidade', label: 'Privacidade' },
    ],
  },
];

export default function Footer() {
  return (
    <footer className="home-foot">
      <div className="wrap">
        <div className="home-foot__grid">
          <div>
            <div className="home-brand" style={{ marginBottom: 16 }}>
              <span className="home-brand__name">Pato</span>
              <span className="home-brand__mark" />
              <span className="home-brand__name">Bravo</span>
            </div>
            <p style={{ color: 'var(--on-dark-soft)', fontSize: 15, maxWidth: '30ch' }}>
              {t('Orçamentos de remodelação ao milímetro. Decida com números, não com surpresas.')}
            </p>
          </div>
          {COLUMNS.map(col => (
            <div key={col.title}>
              <h4 className="home-foot__h4">{t(col.title)}</h4>
              {col.links.map(link => (
                <Link key={link.to} to={link.to} className="home-foot__link">{t(link.label)}</Link>
              ))}
            </div>
          ))}
        </div>
        <div className="home-foot__bot">
          <span>{t('© 2026 PATO + BRAVO · LISBOA, PT')}</span>
          <span>38.7223° N · 9.1393° W</span>
        </div>
      </div>
    </footer>
  );
}
