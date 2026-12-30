import type { ReactNode } from 'react';
import type { QuoteContent, QuoteResponseContent } from '../../types/quoteRequest';
import { t } from '../../i18n';
import { numberedDivisions } from '../../utils/quoteRequest';
import { formatQuantity } from '../../utils/numbers';
import { euros } from '../../utils/numbers';
import { vatDivisor, vatText } from '../../utils/vat';
import { unitLabel } from '../../utils/units';

interface Props {
  content: QuoteContent;
  response: QuoteResponseContent;
  /** Nome do anexo ou a ligação para o descarregar */
  attachment?: ReactNode;
}

/** A proposta tal como vai ser, ou foi, enviada. É a mesma para o empreiteiro e para o cliente. */
export default function QuoteResponseSummary({ content, response, attachment }: Props) {
  const items = new Map(response.items?.map(i => [i.id, i]));
  const net = response.total / vatDivisor(response);
  const rate = response.vatRate;
  const vatNote = vatText(response);
  const general = response.extras?.filter(e => !e.divisionId) ?? [];

  const details = [
    { label: t('Prazo de execução'), value: response.duration },
    { label: t('Data de início possível'), value: response.start },
    { label: t('Validade da proposta'), value: response.validity },
    { label: t('Observações'), value: response.notes },
    { label: t('Anexo'), value: attachment },
    { label: t('Empreiteiro'), value: response.name },
    { label: t('Contacto'), value: response.contact },
  ].filter(row => row.value);

  return (
    <div className="qr-content qs">
      <dl className="qs-total">
        {response.vatIncluded === undefined ? (
          <div><dt>{t('Total')}</dt><dd>{euros(response.total)}</dd></div>
        ) : (
          <>
            {(!response.vatIncluded || rate !== undefined) && <div><dt>{t('Total sem IVA')}</dt><dd>{euros(net)}</dd></div>}
            {response.vatIncluded && rate === undefined && <div><dt>{t('Total com IVA')}</dt><dd>{euros(response.total)}</dd></div>}
            {rate !== undefined && (
              <>
                <div><dt>{t('IVA')} ({formatQuantity(rate)} %)</dt><dd>{euros(net * rate / 100)}</dd></div>
                <div><dt>{t('Total com IVA')}</dt><dd>{euros(net * (1 + rate / 100))}</dd></div>
              </>
            )}
          </>
        )}
        {vatNote && <div className="qs-note">{t(vatNote)}</div>}
      </dl>

      {response.mode === 'total' && content.divisions.length > 1 && <p className="qr-hint">{t('Preço único para a obra toda, sem valores por divisão.')}</p>}
      {response.mode !== 'total' && (
        <p className="qr-hint">
          {response.vatIncluded === undefined ? t('Preços como foram indicados.') : response.vatIncluded ? t('Os preços abaixo incluem IVA.') : t('Os preços abaixo são sem IVA.')}
        </p>
      )}

      {response.mode !== 'total' && numberedDivisions(content).map(division => {
        const whole = response.divisions?.find(d => d.id === division.id);
        const extras = response.extras?.filter(e => e.divisionId === division.id) ?? [];
        const lines = division.sections.flatMap(s => s.items);
        const total = whole?.total ?? [...lines.map(i => items.get(i.id)?.total ?? 0), ...extras.map(e => e.total)].reduce((a, b) => a + b, 0);
        const isEmpty = !whole && extras.length === 0 && !lines.some(i => items.has(i.id));
        return (
          <section key={division.id} className="qr-division">
            <h3>{division.title}<strong>{isEmpty ? t('Não incluído') : euros(total)}</strong></h3>
            {response.mode === 'lines' && !isEmpty && (
              <ul>
                {lines.map(item => {
                  const answer = items.get(item.id);
                  return (
                    <li key={item.id} className={answer ? undefined : 'qa-line--out'}>
                      <span className="qr-ref">{item.ref}</span>
                      <span>
                        {item.name}
                        <small>
                          {answer?.quantity !== undefined
                            ? t('{{quantity}} em vez de {{requested}}', { quantity: `${formatQuantity(answer.quantity)} ${unitLabel(item.unit)}`, requested: formatQuantity(item.quantity) })
                            : `${formatQuantity(item.quantity)} ${unitLabel(item.unit)}`}
                          {answer?.unitPrice !== undefined && ` × ${euros(answer.unitPrice)}`}
                          {answer?.note && ` · ${answer.note}`}
                        </small>
                      </span>
                      <strong>{answer ? euros(answer.total) : t('Não incluído')}</strong>
                    </li>
                  );
                })}
                {extras.map((extra, i) => (
                  <li key={i}>
                    <span className="qr-ref">+</span>
                    <span>{extra.name}<small>{t('Não estava no pedido')}</small></span>
                    <strong>{euros(extra.total)}</strong>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}

      {general.length > 0 && (
        <section className="qr-division">
          <h3>{t('Toda a obra')}<strong>{euros(general.reduce((sum, e) => sum + e.total, 0))}</strong></h3>
          <ul>
            {general.map((extra, i) => (
              <li key={i}>
                <span className="qr-ref">+</span>
                <span>{extra.name}<small>{t('Não estava no pedido')}</small></span>
                <strong>{euros(extra.total)}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}

      <dl className="qr-context">
        {details.map(row => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}
      </dl>
    </div>
  );
}
