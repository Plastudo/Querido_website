import { useMemo, useState } from 'react';
import { t } from '../i18n';

const fmt = (n: number) =>
  new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);

type WorkType = 'remodelacao' | 'construcao';
type Typology = 'T0' | 'T1' | 'T2' | 'T3' | 'T4' | 'T5+';

const TYPOLOGIES: Typology[] = ['T0', 'T1', 'T2', 'T3', 'T4', 'T5+'];

const PRICE_PER_M2: Record<WorkType, { min: number; max: number }> = {
  remodelacao: { min: 200, max: 800 },
  construcao: { min: 1200, max: 1800 },
};

const TYPOLOGY_MULTIPLIER: Record<Typology, number> = {
  T0: 0.94, T1: 0.98, T2: 1, T3: 1.05, T4: 1.1, 'T5+': 1.16,
};

const EXTERIOR_PRICE_PER_M2: Record<WorkType, { min: number; max: number }> = {
  remodelacao: { min: 30, max: 120 },
  construcao: { min: 180, max: 270 },
};

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

export default function HeroCalculator() {
  const [workType, setWorkType] = useState<WorkType>('remodelacao');
  const [typology, setTypology] = useState<Typology>('T2');
  const [area, setArea] = useState(90);
  const [exteriorArea, setExteriorArea] = useState(0);

  const { min, max } = useMemo(() => {
    const mult = TYPOLOGY_MULTIPLIER[typology];
    const total_min = area * PRICE_PER_M2[workType].min * mult + exteriorArea * EXTERIOR_PRICE_PER_M2[workType].min;
    const total_max = area * PRICE_PER_M2[workType].max * mult + exteriorArea * EXTERIOR_PRICE_PER_M2[workType].max;
    return { min: roundTo(total_min, 500), max: roundTo(total_max, 500) };
  }, [workType, typology, area, exteriorArea]);

  return (
    <div className={`hero-calc${workType === 'construcao' ? ' hero-calc--inverted' : ''}`}>
      <span className="q-tick" style={{ top: -7, left: -7 }} />
      <span className="q-tick" style={{ top: -7, right: -7 }} />
      <span className="q-tick" style={{ bottom: -7, left: -7 }} />
      <span className="q-tick" style={{ bottom: -7, right: -7 }} />

      <span className="q-label" style={{ display: 'block', marginBottom: 18 }}>{t('Simulador rápido')}</span>

      <div className="hero-calc__toggle">
        <button
          type="button"
          className={`hero-calc__toggle-btn${workType === 'remodelacao' ? ' hero-calc__toggle-btn--active' : ''}`}
          onClick={() => setWorkType('remodelacao')}
        >
          {t('Remodelação integral')}
        </button>
        <button
          type="button"
          className={`hero-calc__toggle-btn${workType === 'construcao' ? ' hero-calc__toggle-btn--active' : ''}`}
          onClick={() => setWorkType('construcao')}
        >
          {t('Construção nova')}
        </button>
      </div>

      <div className="hero-calc__field hero-calc__field--type">
        <span className="hero-calc__field-label">{t('Tipologia')}</span>
        <div className="hero-calc__pills">
          {TYPOLOGIES.map(option => (
            <button
              key={option}
              type="button"
              className={`hero-calc__pill${typology === option ? ' hero-calc__pill--active' : ''}`}
              onClick={() => setTypology(option)}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      <div className="hero-calc__field">
        <span className="hero-calc__field-label">
          {t('Área da casa')} <b>{area} m²</b>
        </span>
        <input
          type="range"
          className="hero-calc__range"
          min={30}
          max={400}
          step={5}
          value={area}
          onChange={e => setArea(Number(e.target.value))}
        />
      </div>

      <div className="hero-calc__field">
        <span className="hero-calc__field-label">
          {t('Áreas exteriores')} <b>{exteriorArea} m²</b>
        </span>
        <input
          type="range"
          className="hero-calc__range"
          min={0}
          max={300}
          step={5}
          value={exteriorArea}
          onChange={e => setExteriorArea(Number(e.target.value))}
        />
      </div>

      <div className="hero-calc__field hero-calc__field--region">
        <span className="hero-calc__field-label">{t('Região')}</span>
        <button type="button" className="hero-calc__region" disabled>
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="7" width="10" height="7" rx="1.2" /><path d="M5 7 V4.5 A3 3 0 0 1 11 4.5 V7" />
          </svg>
          {t('Em breve')}
        </button>
      </div>

      <div className="hero-calc__result">
        <span className="q-label" style={{ display: 'block', marginBottom: 6 }}>{t('Estimativa')}</span>
        <b className="hero-calc__price">{fmt(min)} – {fmt(max)}</b>
        <span className="hero-calc__note">{t('Valores indicativos · orçamento real após questionário')}</span>
      </div>
    </div>
  );
}
