import { useEffect, useState, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useDivisions, type Division } from '../hooks/useDivisions';
import type { Region, Project } from '../types';
import { submitLead } from '../services/leadService';
import Footer from '../components/Footer';
import HeroCalculator from '../components/HeroCalculator';
import ExampleBudget from '../components/ExampleBudget';
import HouseModel from '../components/HouseModel';
import { useExampleBudget } from '../hooks/useExampleBudget';
import { t, tc } from '../i18n';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useRevealOnScroll } from '../hooks/useRevealOnScroll';

const fmt = (n: number) =>
  new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);

/* ── Plantas técnicas (vista de cima) por tipo de divisão ── */
const FLOOR_PLANS: Record<string, React.ReactNode> = {
  cozinha: <>
    <rect x="1" y="1" width="54" height="42"/>
    <path d="M1 9 H38"/>
    <rect x="5" y="2.5" width="11" height="5.5"/>
    <circle cx="8" cy="4.4" r="0.8"/><circle cx="13" cy="4.4" r="0.8"/>
    <circle cx="8" cy="6.4" r="0.8"/><circle cx="13" cy="6.4" r="0.8"/>
    <rect x="22" y="2.5" width="11" height="5.5" rx="1"/>
    <circle cx="27.5" cy="5.2" r="1.3"/>
    <path d="M9 9 V25"/>
    <rect x="2.5" y="11" width="6.5" height="8"/>
    <rect x="22" y="23" width="21" height="12" rx="1"/>
    <path d="M44 43 V33"/><path d="M44 33 A10 10 0 0 1 54 43"/>
  </>,
  casabanho: <>
    <rect x="1" y="1" width="54" height="42"/>
    <rect x="3" y="3" width="20" height="9" rx="2.5"/>
    <circle cx="6.5" cy="7.5" r="0.9"/>
    <rect x="39" y="3" width="14" height="7" rx="1"/>
    <path d="M42.5 3.5 a4 3 0 0 0 7 0"/>
    <rect x="5" y="25" width="7.5" height="3.4"/>
    <ellipse cx="8.7" cy="34" rx="4" ry="5"/>
    <path d="M51 41 V31"/><path d="M51 31 A10 10 0 0 0 41 41"/>
  </>,
  sala: <>
    <rect x="1" y="1" width="54" height="42"/>
    <rect x="4" y="29" width="27" height="10" rx="1.5"/>
    <path d="M4 33 H31 M13 29 V33 M22 29 V33"/>
    <rect x="9" y="17" width="16" height="8" rx="1"/>
    <rect x="4" y="3" width="9" height="9" rx="1.5"/>
    <path d="M4 8 H13"/>
    <rect x="46" y="5" width="7" height="16" rx="1"/>
    <path d="M44 42 V32"/><path d="M44 32 A10 10 0 0 1 54 42"/>
  </>,
  quarto: <>
    <rect x="1" y="1" width="54" height="42"/>
    <rect x="13" y="9" width="30" height="27" rx="1.5"/>
    <path d="M13 18 H43"/>
    <rect x="16" y="11" width="11" height="5.5" rx="1"/>
    <rect x="29" y="11" width="11" height="5.5" rx="1"/>
    <rect x="3" y="9" width="8" height="7"/>
    <rect x="45" y="9" width="8" height="7"/>
    <path d="M44 43 V33"/><path d="M44 33 A10 10 0 0 1 54 43"/>
  </>,
  corredor: <>
    <rect x="1" y="1" width="54" height="42"/>
    <path d="M1 14 H40 M1 30 H40"/>
    <path d="M12 14 V6"/><path d="M12 6 A8 8 0 0 1 20 14"/>
    <path d="M30 30 V38"/><path d="M30 38 A8 8 0 0 0 22 30"/>
    <rect x="44" y="5" width="8" height="13" rx="1"/>
    <path d="M52 40 V30"/><path d="M52 30 A10 10 0 0 0 42 40"/>
  </>,
  jardim: <>
    <rect x="1" y="1" width="54" height="42"/>
    <path d="M1 8 H55"/>
    <path d="M7 1 V8 M13 1 V8 M19 1 V8 M25 1 V8 M31 1 V8 M37 1 V8 M43 1 V8 M49 1 V8"/>
    <circle cx="16" cy="25" r="6.5"/>
    <rect x="9.5" y="23" width="4" height="4" rx="1"/>
    <rect x="18.5" y="23" width="4" height="4" rx="1"/>
    <path d="M40 31 h8 l-1.2 8 h-5.6 z"/>
    <path d="M22 43 V37 H38 V43"/>
  </>,
  outros: <>
    <rect x="1" y="1" width="54" height="42"/>
    <path d="M20 1 V43 M1 23 H20 M37 1 V43 M37 24 H55"/>
    <rect x="4" y="4" width="12" height="8" rx="1"/>
    <path d="M4 8 H16"/>
    <rect x="25" y="29" width="9" height="6" rx="1"/>
    <circle cx="46" cy="9" r="3"/>
    <rect x="42" y="30" width="9" height="6" rx="1.5"/>
    <path d="M20 9 A6 6 0 0 0 14 15"/>
    <path d="M37 15 A6 6 0 0 1 31 21"/>
  </>,
  pavimentos: <>
    <rect x="1" y="1" width="54" height="42"/>
    <path d="M1 15 H55 M1 29 H55"/>
    <path d="M14 1 V15 M28 1 V15 M42 1 V15"/>
    <path d="M7 15 V29 M21 15 V29 M35 15 V29 M49 15 V29"/>
    <path d="M14 29 V43 M28 29 V43 M42 29 V43"/>
  </>,
  pintura: <>
    <rect x="1" y="1" width="54" height="42"/>
    <rect x="8" y="8" width="38" height="28"/>
    <path d="M8 8 L1 1 M46 8 L55 1 M8 36 L1 43 M46 36 L55 43"/>
    <path d="M24 8 V36 M8 22 H46"/>
    <circle cx="38" cy="15" r="3"/>
  </>,
  eletricidade: <>
    <rect x="1" y="1" width="54" height="42"/>
    <circle cx="28" cy="22" r="12"/>
    <path d="M28 10 V4 M28 34 V40 M16 22 H10 M40 22 H46"/>
    <path d="M19.5 13.5 L15 9 M36.5 30.5 L41 37 M19.5 30.5 L15 37 M36.5 13.5 L41 9"/>
    <circle cx="28" cy="22" r="4"/>
  </>,
  canalizacao: <>
    <rect x="1" y="1" width="54" height="42"/>
    <path d="M10 8 H46"/>
    <path d="M10 8 V36 M46 8 V36"/>
    <path d="M10 36 H46"/>
    <circle cx="22" cy="22" r="4"/>
    <circle cx="34" cy="22" r="4"/>
    <path d="M22 18 V8 M34 18 V8 M22 26 V36 M34 26 V36"/>
    <path d="M26 22 H30"/>
  </>,
  janelas: <>
    <rect x="1" y="1" width="54" height="42"/>
    <rect x="8" y="8" width="38" height="28"/>
    <path d="M8 8 H46 V36 H8 Z"/>
    <path d="M8 22 H46 M27 8 V36"/>
    <path d="M27 8 V1 M8 22 H1 M46 22 H55 M27 36 V43"/>
  </>,
  escritorio: <>
    <rect x="1" y="1" width="54" height="42"/>
    <rect x="8" y="14" width="38" height="20" rx="1"/>
    <rect x="20" y="8" width="14" height="6" rx="1"/>
    <path d="M8 30 H46"/>
    <rect x="14" y="35" width="26" height="4" rx="1"/>
    <circle cx="15" cy="19" r="1.5"/>
    <circle cx="15" cy="24" r="1.5"/>
  </>,
  garagem: <>
    <rect x="1" y="1" width="54" height="42"/>
    <path d="M1 20 H55"/>
    <path d="M8 1 V20 M16 1 V20 M24 1 V20 M32 1 V20 M40 1 V20 M48 1 V20"/>
    <ellipse cx="17" cy="32" rx="7" ry="4"/>
    <ellipse cx="37" cy="32" rx="7" ry="4"/>
    <rect x="10" y="28" width="34" height="8" rx="1"/>
  </>,
};

interface OfferCardProps {
  label: string;
  heading: string;
  description: string;
  buttonLabel: string;
  source: string;
}

function OfferCard({ label, heading, description, buttonLabel, source }: OfferCardProps) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await submitLead({ email, message, source });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Erro ao enviar. Tente novamente.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="home-pro-card">
      <span className="q-tick" style={{ top: -7, left: -7 }} />
      <span className="q-tick" style={{ bottom: -7, right: -7 }} />

      {submitted ? (
        <div>
          <span className="q-label" style={{ display: 'block', marginBottom: 16 }}>{t('Obrigado')}</span>
          <h3 style={{ fontSize: 'clamp(20px,2.4vw,26px)', letterSpacing: '-0.02em' }}>
            {t('Recebemos o seu pedido — entraremos em contacto brevemente.')}
          </h3>
        </div>
      ) : open ? (
        <form onSubmit={handleSubmit}>
          {error && (
            <div className="form-error" role="alert" style={{ marginBottom: 12 }}>
              {error}
            </div>
          )}
          <div className="form-field">
            <label className="form-label" htmlFor={`${source}-email`}>{t('O seu email')}</label>
            <input
              id={`${source}-email`}
              type="email"
              className="form-input"
              placeholder={t('o.seu@email.com')}
              autoComplete="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              disabled={submitting}
              required
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor={`${source}-message`}>{t('O que pretende?')}</label>
            <textarea
              id={`${source}-message`}
              className="form-textarea"
              placeholder={t('Descreva o projeto ou a obra que tem em mente…')}
              value={message}
              onChange={e => setMessage(e.target.value)}
              disabled={submitting}
              required
            />
          </div>
          <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
            <button type="submit" className="q-btn" disabled={submitting}>
              {submitting ? t('A enviar…') : t('Enviar pedido')}
            </button>
            <button
              type="button"
              className="q-btn q-btn--ghost"
              onClick={() => setOpen(false)}
              disabled={submitting}
            >
              {t('Cancelar')}
            </button>
          </div>
        </form>
      ) : (
        <>
          <span className="q-label" style={{ display: 'block', marginBottom: 16 }}>{label}</span>
          <h3 style={{ fontSize: 'clamp(20px,2.4vw,26px)', letterSpacing: '-0.02em', marginBottom: 12 }}>
            {heading}
          </h3>
          <p style={{ color: 'var(--stone)', fontSize: 15, marginBottom: 24 }}>
            {description}
          </p>
          <button
            className="q-btn"
            onClick={() => setOpen(true)}
            style={{ width: '100%', justifyContent: 'center', marginTop: 'auto' }}
          >
            {buttonLabel} <span className="q-btn__arrow">→</span>
          </button>
        </>
      )}
    </div>
  );
}

function ProVersionSection() {
  return (
    <section className="home-pro-sec">
      <div className="wrap">
        <div className="home-pro-head">
          <span className="q-label home-pro-label">
            <span className="q-plus" style={{ width: 9, height: 9 }} />
            {t('Precisa de mais?')}
          </span>
          <h2 className="home-sec__h2 home-pro-h2">{t('Duas formas de ir mais além.')}</h2>
        </div>

        <div className="home-pro-grid">
          <OfferCard
            label={t('Versão profissional')}
            heading={t('Pretende uma versão profissional?')}
            description={t('Deixe o seu email e conte-nos o que precisa — entramos em contacto consigo.')}
            buttonLabel={t('Pedir contacto')}
            source="versao_profissional"
          />
          <OfferCard
            label={t('Acompanhamento técnico')}
            heading={t('Acompanhamento personalizado')}
            description={t('Pretende acompanhamento personalizado de um dos nossos técnicos para acompanhar as obras da sua casa? Entre em contacto connosco.')}
            buttonLabel={t('Falar com um técnico')}
            source="acompanhamento_tecnico"
          />
        </div>
      </div>
    </section>
  );
}

const REVEALED = '.home-sec__head, .home-room, .home-step, .ex, .home-manifesto .wrap > *, .home-feats, .home-cta-box, .home-pro-head, .home-pro-card';

export default function Home() {
  const mainRef = useRef<HTMLElement>(null);
  const location = useLocation();
  const locationState = location.state as { project?: Project; savedBudgetId?: string } | null;
  const project = locationState?.project;
  const savedBudgetId = locationState?.savedBudgetId;
  const [region] = useState<Region>(project?.region ?? 'Norte');
  const navigate = useNavigate();
  const { divisions, isLoading } = useDivisions();

  const hasProject = !!project && project.divisions.length > 0;
  const activeRegion: Region = hasProject ? project!.region : region;
  const isPhone = useMediaQuery('(max-width: 480px)');
  const example = useExampleBudget(!hasProject);
  const projectTotal = project?.divisions.reduce((sum, d) => sum + d.budget.totalPrice, 0) ?? 0;

  useEffect(() => {
    if (location.hash && !isLoading) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
  }, [location.hash, location.key, isLoading]);

  useRevealOnScroll(mainRef, REVEALED, `${isLoading}-${hasProject}`);

  const handleCategoryClick = (div: Division) => {
    if (!div.prefix) return;
    const activeProject: Project = project ?? { region: activeRegion, divisions: [] };
    navigate(`/questionario-v2/${div.prefix}?region=${activeProject.region}`, {
      state: { project: activeProject, categoryLabel: div.label, savedBudgetId },
    });
  };

  return (
    <main ref={mainRef} className={hasProject ? undefined : 'home-screens'} style={hasProject ? { paddingBottom: 80 } : undefined}>

      {/* ── HERO ── */}
      <section className={`home-hero${hasProject ? '' : ' home-hero--full'}`}>
        <div className="home-hero__in wrap">
          <div className={!hasProject ? 'home-hero__grid' : undefined}>
            <div className="home-hero__text">
              <span className="home-hero__kicker q-label">
                <span className="q-plus" style={{ width: 9, height: 9 }} />
                {hasProject
                  ? `${t('Obra em curso')} · ${project!.divisions.length} ${t(project!.divisions.length === 1 ? 'divisão' : 'divisões')}`
                  : t('Orçamentos de remodelação · em tempo real')
                }
              </span>

              <h1 className="home-hero__h1">
                {hasProject ? (
                  <>{t('Adicione outra')} <em>{t('divisão.')}</em></>
                ) : (
                  <>{t('A sua remodelação')}<em>,</em><br />{t('orçamen')}<img src="/t-logo.webp" className="hero-t-img" alt="t" />{t('ada ao milímetro')}<em>.</em></>

                )}
              </h1>

              <p className="home-hero__sub">
                {hasProject
                  ? t('Escolha a próxima divisão para incluir no orçamento da sua obra.')
                  : t('Escolha as divisões, responda a algumas perguntas e veja o orçamento calcular-se em tempo real — com os preços atuais de materiais e mão de obra.')
                }
              </p>

              {!hasProject && (
                <div className="home-hero__actions">
                  <button
                    className="q-btn q-btn--lg"
                    onClick={() => document.getElementById('divisoes')?.scrollIntoView({ behavior: 'smooth' })}
                  >
                    {t('Crie o seu orçamento')} <span className="q-btn__arrow">→</span>
                  </button>
                  <button
                    className="q-btn q-btn--ghost q-btn--lg"
                    onClick={() => document.getElementById('como')?.scrollIntoView({ behavior: 'smooth' })}
                  >
                    {t('Como funciona')}
                  </button>
                </div>
              )}

              {!hasProject && (
                <div className="home-hero__meta">
                  <div>
                    <span className="q-label" style={{ display: 'block', marginBottom: 5 }}>{t('Divisões')}</span>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                      <b className="home-hero__meta-val">
                        {isLoading ? '—' : divisions.filter(d => !!d.prefix).length}
                      </b>
                      {!isLoading && divisions.some(d => !d.prefix) && (
                        <span className="home-hero__soon"><em>+</em> {t('em breve')}</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <span className="q-label" style={{ display: 'block', marginBottom: 5 }}>{t('Materiais')}</span>
                    <b className="home-hero__meta-val">{t('Personalizáveis')}</b>
                  </div>
                  <div>
                    <span className="q-label" style={{ display: 'block', marginBottom: 5 }}>{t('Preços')}</span>
                    <b className="home-hero__meta-val">{t('Atualizados')}</b>
                  </div>
                </div>
              )}
            </div>

            {!hasProject && !isPhone && <HeroCalculator />}
          </div>
        </div>
      </section>

      {/* ── DIVISÕES ── */}
      <section className="home-sec" id="divisoes" style={hasProject ? { paddingTop: 48 } : undefined}>
        <div className="wrap">
          {!hasProject && (
            <div className="home-sec__head">
              <div>
                <span className="home-sec__num">
                  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2.5 2 V14 H14.5 Z"/><path d="M5.5 14 v-2 M8.5 14 v-2 M11.5 14 v-2"/>
                  </svg>
                  {t('01 / DIVISÕES')}
                </span>
                <h2 className="home-sec__h2">{t('O que está a planear renovar?')}</h2>
                <p className="home-sec__sub">{t('Comece por uma divisão — depois pode juntar cozinha, casa de banho e mais divisões na mesma obra.')}</p>
              </div>
              <span className="q-annot">
                <span className="mouse-only">{t('clique para começar')}</span>
                <span className="touch-only">{t('toque para começar')}</span>
              </span>
            </div>
          )}

          <div id="rooms-grid" className="home-rooms">
            {isLoading
              ? [...Array(8)].map((_, i) => (
                  <div key={i} className="home-room home-room--loading" />
                ))
              : divisions.map(div => {
                  const isAvailable = !!div.prefix;
                  const plan = FLOOR_PLANS[div.icon_type];
                  return (
                    <div
                      key={div.id}
                      role={isAvailable ? 'button' : undefined}
                      tabIndex={isAvailable ? 0 : undefined}
                      onClick={() => isAvailable && handleCategoryClick(div)}
                      onKeyDown={e => { if (isAvailable && (e.key === 'Enter' || e.key === ' ')) handleCategoryClick(div); }}
                      className={`home-room${!isAvailable ? ' home-room--locked' : ''}`}
                    >
                      {!isAvailable && (
                        <span className="home-room__lock" aria-hidden="true">
                          <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="3" y="7" width="10" height="7" rx="1.2"/><path d="M5 7 V4.5 A3 3 0 0 1 11 4.5 V7"/>
                          </svg>
                        </span>
                      )}
                      <svg className="home-room__tag" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="var(--clay)" strokeWidth="1.5" strokeLinecap="round">
                        <line x1="6" y1="0" x2="6" y2="12"/>
                        <line x1="0" y1="6" x2="12" y2="6"/>
                      </svg>
                      {plan ? (
                        <svg
                          className="home-room__plan"
                          viewBox="0 0 56 44"
                          fill="none"
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          {plan}
                        </svg>
                      ) : (
                        <svg
                          className="home-room__plan"
                          viewBox="0 0 56 44"
                          fill="none"
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <rect x="1" y="1" width="54" height="42"/>
                          <path d="M28 22 m-8 0 a8 8 0 1 0 16 0 a8 8 0 1 0 -16 0"/>
                        </svg>
                      )}
                      <div className="home-room__name">
                        {tc(div.label)}
                        {!isAvailable && (
                          <span className="home-room__soon" style={{ marginLeft: 8, fontSize: 10, fontFamily: 'var(--font-mono)', letterSpacing: '0.1em', color: 'var(--stone)', textTransform: 'uppercase' }}>
                            {t('em breve')}
                          </span>
                        )}
                      </div>
                      <div className="home-room__price">{tc(div.subtitle ?? '')}</div>
                    </div>
                  );
                })
            }
          </div>
        </div>
      </section>

      {/* ── SIMULADOR (no telemóvel vem depois das divisões) ── */}
      {!hasProject && isPhone && (
        <section>
          <div className="wrap">
            <HeroCalculator />
          </div>
        </section>
      )}

      {/* ── COMO FUNCIONA (apenas sem projeto) ── */}
      {!hasProject && (
        <section className="home-sec" id="como">
          <div className="wrap">
            <div className="home-sec__head">
              <div>
                <span className="home-sec__num">
                  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M11 1.5 l3.5 3.5 -8.5 8.5 -4.5 1 1 -4.5 z"/><path d="M9.8 2.7 l3.5 3.5"/>
                  </svg>
                  {t('02 / O PROCESSO')}
                </span>
                <h2 className="home-sec__h2">{t('Três passos entre a ideia e o orçamento.')}</h2>
              </div>
              <span className="q-annot">{t('tempo médio · 4 min')}</span>
            </div>

            <div className="home-steps">
              <div className="home-step">
                <span className="home-step__bar" />
                <svg className="home-step__tool" width="22" height="22" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M7 5 V27 H29 Z"/><path d="M11 27 v-3 M15 27 v-3 M19 27 v-3 M23 27 v-3"/>
                </svg>
                <span className="home-step__n">{t('PASSO 01')}</span>
                <h3>{t('Escolha as divisões')}</h3>
                <p>{t('Cozinha, casa de banho, sala, quarto… Selecione tudo o que quer remodelar. Pode somar quantas divisões precisar.')}</p>
              </div>
              <div className="home-step">
                <span className="home-step__bar" />
                <svg className="home-step__tool" width="22" height="22" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 4 l7 7 -15 15 -8 2 2 -8 z"/><path d="M19 6 l7 7"/>
                </svg>
                <span className="home-step__n">{t('PASSO 02')}</span>
                <h3>{t('Responda ao questionário')}</h3>
                <p>{t('Materiais, acabamentos e dimensões. Perguntas claras e visuais, divisão a divisão — sem jargão técnico.')}</p>
              </div>
              <div className="home-step">
                <span className="home-step__bar" />
                <svg className="home-step__tool" width="22" height="22" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="13" width="28" height="6" rx="1.5"/><rect x="13" y="14.3" width="6" height="3.4" rx="1.7"/>
                  <path d="M14.6 14.3 v3.4 M17.4 14.3 v3.4"/>
                </svg>
                <span className="home-step__n">{t('PASSO 03')}</span>
                <h3>{t('Veja o orçamento ao vivo')}</h3>
                <p>{t('Cada resposta atualiza o valor na hora. Guarde, reveja e compare os cenários na sua área de cliente.')}</p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── MANIFESTO (apenas sem projeto) ── */}
      {!hasProject && (
        <section className="home-manifesto">
          <div className="wrap home-manifesto__in">
            <div>
              <span className="home-manifesto__quote" aria-hidden="true">“</span>
              <span className="q-label home-manifesto__label">
                <span className="q-plus" style={{ width: 9, height: 9 }} />
                {t('O nosso compromisso')}
              </span>
              <p className="home-manifesto__text">
                {t('Trazemos o')} <em>{t('know-how')}</em> {t('de profissionais da área para lhe ajudar a decompor a sua obra, para que possa tomar as decisões certas, informadas.')}
              </p>
            </div>
            <HouseModel />
          </div>
        </section>
      )}

      {/* ── EXEMPLO (apenas sem projeto) ── */}
      {!hasProject && example !== null && (
        <ExampleBudget
          budget={example}
          onStart={() => document.getElementById('divisoes')?.scrollIntoView({ behavior: 'smooth' })}
        />
      )}

      {/* ── PORQUÊ O PATO + BRAVO (apenas sem projeto) ── */}
      {!hasProject && (
        <section className="home-why home-sec" id="porque">
          <div className="wrap">
            <div className="home-sec__head">
              <div>
                <span className="home-sec__num" style={{ color: 'var(--on-dark-soft)' }}>
                  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="1" y="6" width="14" height="4" rx="1"/><rect x="6" y="6.8" width="4" height="2.4" rx="1.2"/>
                  </svg>
                  0{example === null ? 3 : 4} {t('/ PORQUÊ O PATO + BRAVO')}
                </span>
                <h2 className="home-sec__h2" style={{ color: '#fff' }}>{t('Números honestos, antes da primeira parede.')}</h2>
              </div>
            </div>
            <div className="home-feats">
              {[
                { n: '// 01', t: t('Preços sempre atuais'), p: t('Ligado a uma base de dados de preços de materiais e mão de obra, atualizada continuamente. O que vê reflete o mercado de hoje.') },
                { n: '// 02', t: t('Cálculo em tempo real'), p: t('O valor muda à medida que decide. Sem formulários para enviar, sem esperar dias por um técnico.') },
                { n: '// 03', t: t('A sua área de cliente'), p: t('Guarde vários cenários lado a lado, reveja e reabra os orçamentos quando quiser. A sua remodelação, organizada.') },
                { n: '// 04', t: t('Sem surpresas'), p: t('Não prometemos valores, ajudamos a decompô-los para perceber os custos reais e tomar decisões informadas.') },
              ].map(f => (
                <div key={f.n} className="home-feat">
                  <span className="q-label" style={{ color: 'var(--clay)', display: 'block', marginBottom: 14 }}>{f.n}</span>
                  <h3 style={{ color: '#fff', fontSize: 22, letterSpacing: '-0.02em' }}>{f.t}</h3>
                  <p style={{ color: 'var(--on-dark-soft)', marginTop: 11, fontSize: 16 }}>{f.p}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── CTA (apenas sem projeto) ── */}
      {!hasProject && (
        <section className="home-cta-sec">
          <div className="wrap">
            <div className="home-cta-box">
              <span className="q-tick" style={{ top: -7, left: -7 }} />
              <span className="q-tick" style={{ bottom: -7, right: -7 }} />
              <div>
                <h2 className="home-sec__h2" style={{ marginTop: 0 }}>
                  {t('Pronto para orçamentar a sua casa?')}
                </h2>
                <p style={{ color: 'var(--stone)', marginTop: 14, fontSize: 17 }}>
                  {t('Crie o primeiro orçamento em minutos. Guarde, ajuste e compare quando quiser.')}
                </p>
              </div>
              <button
                className="q-btn"
                onClick={() => document.getElementById('divisoes')?.scrollIntoView({ behavior: 'smooth' })}
              >
                {t('Criar orçamento grátis')} <span className="q-btn__arrow">→</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ── VERSÃO PROFISSIONAL (captação de leads) ── */}
      {!hasProject && <ProVersionSection />}

      {/* ── FOOTER ── */}
      <Footer />

      {/* ── Friso fixo — obra em curso ── */}
      {hasProject && (
        <div className="home-bar">
          <span className="home-bar__wide" style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 400, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.12em', whiteSpace: 'nowrap', flexShrink: 0 }}>
            {t('Obra em curso')}
          </span>
          <div className="home-bar__wide" style={{ width: 1, height: 32, background: 'var(--line-2)', flexShrink: 0 }} />
          <div className="home-bar__list home-bar__wide">
            {project!.divisions.map((d, i) => (
              <div key={i} style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '5px 12px',
                background: 'rgba(217,119,66,0.08)',
                border: '1px solid rgba(217,119,66,0.22)',
                borderRadius: 'var(--radius)',
                whiteSpace: 'nowrap', flexShrink: 0,
              }}>
                <span style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--clay)', display: 'inline-block' }} />
                <span style={{ fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 600, color: 'var(--clay)' }}>{tc(d.label)}</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--clay)', opacity: 0.7, fontVariantNumeric: 'tabular-nums' }}>
                  {fmt(d.budget.totalPrice)}
                </span>
              </div>
            ))}
          </div>
          <div className="home-bar__wide" style={{ width: 1, height: 32, background: 'var(--line-2)', flexShrink: 0 }} />
          <div className="home-bar__total">
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--stone)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 2 }}>
              {t('Total parcial')}
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 700, color: 'var(--ink)', letterSpacing: '-0.02em' }}>
              {fmt(projectTotal)}
            </div>
          </div>
          <button
            onClick={() => navigate('/orcamento/obra', { state: { project, savedBudgetId } })}
            className="btn btn-primary"
            style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <span>{t('Ver orçamento')}<span className="home-bar__wide"> {t('completo')}</span></span>
            <svg width="14" height="14" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      )}
    </main>
  );
}
