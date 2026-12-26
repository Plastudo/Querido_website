import { EXAMPLE_AREA, EXAMPLE_LINES } from '../hooks/useExampleBudget';
import type { LiveBudget } from '../types/questionnaire';
import { unitLabel } from '../utils/units';
import { t, tc } from '../i18n';

const eur = (n: number, decimals = 0) =>
  `${n.toLocaleString('pt-PT', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} €`;
const qty = (n: number) => n.toLocaleString('pt-PT', { maximumFractionDigits: 2 });

interface Props {
  budget: LiveBudget | undefined;
  onStart?: () => void;
}

export default function ExampleBudget({ budget, onStart }: Props) {
  const items = budget?.categories.flatMap(c => c.items);
  const totals = budget?.totals;
  const split = [
    { label: t('Materiais'), value: totals?.material ?? 0, tint: '#d5dce3' },
    { label: t('Mão de obra'), value: totals?.labor ?? 0, tint: '#d4dfd6' },
    { label: t('Indiretos'), value: totals?.overhead ?? 0, tint: '#e3dfda' },
  ];

  return (
    <section className="home-sec" id="exemplo">
      <div className="wrap">
        <div className="home-sec__head">
          <div>
            <span className="home-sec__num">
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3.5 1.5 h9 v13 h-9 z"/><path d="M6 5 h4 M6 8 h4 M6 11 h2"/>
              </svg>
              {t('03 / SIMULAÇÃO DE EXEMPLO')}
            </span>
            <h2 className="home-sec__h2 ex__h2">{t('A régua para medir qualquer orçamento.')}</h2>
            <p className="home-sec__sub">{t('Simule a obra com base nos preços de mercado e compare com os orçamentos reais que receber.')}</p>
          </div>
          <span className="q-annot">{t('Inclui mão de obra')}</span>
        </div>

        <div className="ex" aria-busy={!budget}>
          <div>
            <div className="ex__top">
              <span aria-hidden="true">1</span>
              <div>
                <h3>{t('Casa de banho de')} {EXAMPLE_AREA} m²</h3>
                <small>{EXAMPLE_LINES} {t('alíneas')}</small>
              </div>
            </div>
            <table className="ex__table">
              <thead>
                <tr>
                  <th scope="col">{t('Descrição')}</th>
                  <th scope="col">{t('Quant.')}</th>
                  <th scope="col">{t('Un.')}</th>
                  <th scope="col">{t('Preço /un')}</th>
                  <th scope="col">{t('Preço total')}</th>
                </tr>
              </thead>
              <tbody>
                {items
                  ? items.map(i => (
                      <tr key={i.optionId}>
                        <td><span>{tc(i.description)}</span></td>
                        <td>{qty(i.quantity)}</td>
                        <td>{unitLabel(i.unit ?? 'un')}</td>
                        <td>{eur(i.totalCost / i.quantity, 2)}</td>
                        <td>{eur(i.totalCost)}</td>
                      </tr>
                    ))
                  : Array.from({ length: EXAMPLE_LINES }, (_, i) => <tr key={i}><td colSpan={5} /></tr>)}
              </tbody>
            </table>
          </div>

          <div className="ex__side">
            <span>{t('Total estimado')}</span>
            <strong>{totals ? eur(totals.grand) : '—'}</strong>
            <h3>{t('Como se divide o custo')}</h3>
            {split.map(s => {
              const share = totals ? (s.value / totals.grand) * 100 : 0;
              return (
                <div key={s.label} className="bw-split__row">
                  <div style={{ width: `${share}%`, background: s.tint }} />
                  <span>{s.label}</span>
                  {totals && <small>{Math.round(share)}%</small>}
                  {totals && <strong>{eur(s.value)}</strong>}
                </div>
              );
            })}
            {onStart && (
              <button className="q-btn" onClick={onStart}>
                {t('Orçamentar a minha casa de banho')} <span className="q-btn__arrow">→</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
