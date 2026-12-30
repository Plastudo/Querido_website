import type { QuoteContent } from '../../types/quoteRequest';
import { t } from '../../i18n';
import { contextRows, MEASURES_NOTICE, numberedDivisions } from '../../utils/quoteRequest';
import { formatQuantity } from '../../utils/numbers';
import { unitLabel } from '../../utils/units';

/** O que o empreiteiro vê. É o mesmo na revisão do cliente e na página do link. */
export default function QuoteRequestContent({ content }: { content: QuoteContent }) {
  const context = contextRows(content.context);

  return (
    <div className="qr-content">
      {numberedDivisions(content).map(division => (
        <section key={division.id} className="qr-division">
          <h3>{division.title}</h3>
          {division.sections.map((section, i) => (
            <div key={i}>
              {section.title && <h4>{section.title}</h4>}
              <ul>
                {section.items.map(item => (
                  <li key={item.id}>
                    <span className="qr-ref">{item.ref}</span>
                    <span>{item.name}</span>
                    <strong>{formatQuantity(item.quantity)} {unitLabel(item.unit)}</strong>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}

      <p className="qr-notice">{t(MEASURES_NOTICE)}</p>


      {context.length > 0 && (
        <dl className="qr-context">
          {context.map(row => (
            <div key={row.label}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
