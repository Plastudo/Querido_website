import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import Footer from './Footer';

interface Props {
  label: string;
  title: string;
  intro: string;
  children: React.ReactNode;
}

export default function InfoPage({ label, title, intro, children }: Props) {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <>
      <main className="info-page">
        <div className="wrap">
          <span className="q-label">{label}</span>
          <h1 className="info-page__h1">{title}</h1>
          <p className="info-page__intro">{intro}</p>
          {children}
        </div>
      </main>
      <Footer />
    </>
  );
}
