import type { QuoteContext } from '../../types/quoteRequest';
import { t } from '../../i18n';
import { MAX_PROJECT_NAME } from '../../utils/projectName';
import { dateLabel, dateOptions, floorLabel, floorOptions, MATERIALS, YES_NO } from '../../utils/quoteRequest';

interface Props {
  title: string;
  context: QuoteContext;
  onTitleChange: (title: string) => void;
  onContextChange: (context: QuoteContext) => void;
}

export default function QuoteRequestForm({ title, context, onTitleChange, onContextChange }: Props) {
  const text = (key: 'zone' | 'name' | 'contact' | 'address', label: string, maxLength: number, placeholder?: string) => (
    <label className="qr-field">
      <span>{label}</span>
      <input
        type="text" value={context[key] ?? ''} maxLength={maxLength} placeholder={placeholder}
        onChange={e => onContextChange({ ...context, [key]: e.target.value })}
      />
    </label>
  );

  const select = (key: 'date' | 'floor', label: string, options: string[], labelOf: (value: string) => string) => {
    const value = context[key] ?? '';
    return (
      <label className="qr-field">
        <span>{label}</span>
        <select value={value} onChange={e => onContextChange({ ...context, [key]: e.target.value })}>
          <option value="">{t('Escolher')}</option>
          {value && !options.includes(value) && <option value={value}>{labelOf(value)}</option>}
          {options.map(o => <option key={o} value={o}>{labelOf(o)}</option>)}
        </select>
      </label>
    );
  };

  const choice = (key: 'elevator' | 'occupied' | 'materials', label: string, options: readonly { value: string; label: string }[]) => (
    <div className="qr-field" role="group" aria-labelledby={`qr-${key}`}>
      <span id={`qr-${key}`}>{label}</span>
      <div className="qr-choices">
        {options.map(o => (
          <button
            key={o.value} type="button" className="bw-pill" aria-pressed={context[key] === o.value}
            onClick={() => onContextChange({ ...context, [key]: context[key] === o.value ? undefined : o.value })}
          >
            {t(o.label)}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <>
      <label className="qr-field">
        <span>{t('Título do pedido')}</span>
        <input type="text" required value={title} maxLength={MAX_PROJECT_NAME} onChange={e => onTitleChange(e.target.value)} />
      </label>

      <h3 className="qr-heading">{t('Sobre a obra')} <small>{t('opcional')}</small></h3>
      <div className="qr-fields">
        {text('zone', t('Zona'), 120, t('Ex.: Porto, Bonfim'))}
        {select('date', t('Data pretendida'), dateOptions(), dateLabel)}
        {select('floor', t('Andar'), floorOptions(), floorLabel)}
        {choice('elevator', t('Elevador'), YES_NO)}
        {choice('occupied', t('Casa habitada durante a obra'), YES_NO)}
        {choice('materials', t('Quem compra os materiais'), MATERIALS)}
      </div>
      <label className="qr-field">
        <span>{t('Notas')}</span>
        <textarea
          rows={3} value={context.notes ?? ''} maxLength={1000}
          placeholder={t('Ex.: horários do prédio, estacionamento, preferências')}
          onChange={e => onContextChange({ ...context, notes: e.target.value })}
        />
      </label>

      <h3 className="qr-heading">{t('Os seus dados')} <small>{t('opcional')}</small></h3>
      <p className="qr-hint">{t('O empreiteiro só vê o que preencher aqui.')}</p>
      <div className="qr-fields">
        {text('name', t('Nome'), 80)}
        {text('contact', t('Contacto'), 120, t('Telefone ou email'))}
      </div>
      {text('address', t('Morada'), 200)}
    </>
  );
}
