import { useId, type ReactNode } from 'react';
import type { QuoteAttachment, QuoteContent, QuoteItem } from '../../types/quoteRequest';
import { t } from '../../i18n';
import { formatQuantity, MEASURES_NOTICE, numberedDivisions } from '../../utils/quoteRequest';
import { linePair, type DraftError, type LineDraft, type ResponseDraft } from '../../utils/quoteResponse';
import { unitLabel } from '../../utils/units';
import AttachmentField from './AttachmentField';
import VatFields from './VatFields';

const MODES = [
  { value: 'lines', title: 'Preço por linha', text: 'Um preço para cada trabalho. É o mais fácil de comparar.' },
  { value: 'global', title: 'Preço global', text: 'Um valor para a obra toda ou para cada divisão.' },
  { value: 'pdf', title: 'O meu orçamento em PDF', text: 'Anexa o seu documento e indica o total.' },
] as const;

interface Props {
  content: QuoteContent;
  draft: ResponseDraft;
  onChange: (patch: Partial<ResponseDraft>) => void;
  attachment: File | QuoteAttachment | null;
  onAttachmentChange: (file: File | null) => void;
  errors: DraftError[];
  /** O empreiteiro tem de indicar o contacto e o IVA; o cliente pode não os saber */
  strict: boolean;
}

const EMPTY_LINE: LineDraft = { basis: 'unit', value: '' };

/** Resposta a um pedido: preenchida pelo empreiteiro no link, ou revista pelo cliente a partir de um PDF. */
export default function QuoteResponseForm({ content, draft, onChange, attachment, onAttachmentChange, errors, strict }: Props) {
  const errorOf = (field: string) => {
    const found = errors.find(e => e.field === field);
    return found && t(found.message);
  };
  const setLine = (id: string, patch: Partial<LineDraft>) =>
    onChange({ lines: { ...draft.lines, [id]: { ...EMPTY_LINE, ...draft.lines[id], ...patch } } });
  const setExtra = (index: number, patch: Partial<ResponseDraft['extras'][number]>) =>
    onChange({ extras: draft.extras.map((e, i) => (i === index ? { ...e, ...patch } : e)) });

  const question = strict ? t('Como quer responder?') : t('Tipo de preço');
  const divisions = numberedDivisions(content);
  const asksByDivision = draft.mode === 'global' && divisions.length > 1;
  const field = (key: 'name' | 'contact' | 'duration' | 'start' | 'validity', label: string, maxLength: number, placeholder = '') => (
    <Field label={t(label)} name={key} error={errorOf(key)}>
      {props => <input {...props} type="text" maxLength={maxLength} placeholder={placeholder && t(placeholder)} value={draft[key]} onChange={e => onChange({ [key]: e.target.value })} />}
    </Field>
  );

  return (
    <div className="qa">
      <section data-field="mode">
        <h2>{question}</h2>
        <div className="qa-modes" role="radiogroup" aria-label={question}>
          {MODES.filter(m => strict || m.value !== 'pdf').map(m => (
            <button key={m.value} type="button" role="radio" aria-checked={draft.mode === m.value} onClick={() => onChange({ mode: m.value })}>
              <strong>{t(m.title)}</strong>
              <span>{t(m.text)}</span>
            </button>
          ))}
        </div>
        <ErrorText>{errorOf('mode')}</ErrorText>
      </section>

      {draft.mode && (
        <section data-field="prices">
          <h2>{t('Preços')}</h2>
          {strict && <p className="qr-notice">{t(MEASURES_NOTICE)}</p>}

          {draft.mode === 'lines' && (
            <>
              <p className="qr-hint">{t('Escreva o preço por unidade ou o total: o outro é calculado. As linhas sem preço ficam como não incluídas.')}</p>
              <ErrorText>{errorOf('prices')}</ErrorText>
              {divisions.map(division => (
                <div key={division.id} className="qr-division qa-division">
                  <h3>{division.title}</h3>
                  {division.sections.map((section, i) => (
                    <div key={i}>
                      {section.title && <h4>{section.title}</h4>}
                      <ul>
                        {section.items.map(item => (
                          <Line
                            key={item.id}
                            item={item}
                            line={draft.lines[item.id]}
                            onChange={patch => setLine(item.id, patch)}
                            error={errorOf(`line:${item.id}`)}
                            quantityError={errorOf(`quantity:${item.id}`)}
                          />
                        ))}
                      </ul>
                    </div>
                  ))}
                  {draft.extras.map((extra, i) => extra.divisionId === division.id && (
                    <div key={i} className="qa-extra" data-field={`extra:${i}`}>
                      <label>
                        <span>{t('Trabalho em falta')}</span>
                        <input type="text" maxLength={200} value={extra.name} onChange={e => setExtra(i, { name: e.target.value })} />
                      </label>
                      <label>
                        <span>{t('Total (€)')}</span>
                        <input type="text" inputMode="decimal" maxLength={15} value={extra.total} onChange={e => setExtra(i, { total: e.target.value })} />
                      </label>
                      <button type="button" className="qr-link" onClick={() => onChange({ extras: draft.extras.filter((_, j) => j !== i) })}>{t('Retirar')}</button>
                      <ErrorText>{errorOf(`extra:${i}`)}</ErrorText>
                    </div>
                  ))}
                  {draft.extras.length < 50 && (
                    <button type="button" className="qr-link" onClick={() => onChange({ extras: [...draft.extras, { divisionId: division.id, name: '', total: '' }] })}>
                      {t('Acrescentar um trabalho em falta')}
                    </button>
                  )}
                </div>
              ))}
            </>
          )}

          {asksByDivision && (
            <div className="qr-choices" role="group" aria-label={t('O preço é')}>
              <Pill active={draft.scope === 'divisions'} onClick={() => onChange({ scope: 'divisions' })}>{t('Um preço por divisão')}</Pill>
              <Pill active={draft.scope === 'total'} onClick={() => onChange({ scope: 'total' })}>{t('Um preço para a obra toda')}</Pill>
            </div>
          )}

          {asksByDivision && draft.scope === 'divisions' && (
            <div data-field="divisions">
              <p className="qr-hint">{t('Deixe em branco as divisões que não inclui.')}</p>
              {divisions.map(division => (
                <Field key={division.id} label={`${division.title} (€)`} name={`division:${division.id}`} error={errorOf(`division:${division.id}`)}>
                  {props => (
                    <input {...props} type="text" inputMode="decimal" maxLength={15} value={draft.divisions[division.id] ?? ''} onChange={e => onChange({ divisions: { ...draft.divisions, [division.id]: e.target.value } })} />
                  )}
                </Field>
              ))}
              <ErrorText>{errorOf('divisions')}</ErrorText>
            </div>
          )}

          {(draft.mode === 'pdf' || (draft.mode === 'global' && (!asksByDivision || draft.scope === 'total'))) && (
            <Field label={t('Preço total (€)')} name="total" error={errorOf('total')}>
              {props => <input {...props} type="text" inputMode="decimal" maxLength={15} value={draft.total} onChange={e => onChange({ total: e.target.value })} />}
            </Field>
          )}

          {draft.mode === 'pdf' && (
            <div data-field="attachment">
              <AttachmentField label={t('O seu orçamento (PDF, até 10 MB)')} attachment={attachment} onChange={onAttachmentChange} />
              <ErrorText>{errorOf('attachment')}</ErrorText>
            </div>
          )}

          <VatFields draft={draft} onChange={onChange} canBeUnknown={!strict} vatError={errorOf('vat')} rateError={errorOf('rate')} />
        </section>
      )}

      {draft.mode && (
        <section>
          <h2>{t('Condições')}</h2>
          <div className="qr-fields">
            {field('duration', 'Prazo de execução', 120, 'Ex.: 3 semanas')}
            {field('start', 'Data de início possível', 80, 'Ex.: março')}
            {field('validity', 'Validade da proposta', 80, 'Ex.: 30 dias')}
          </div>
          <Field label={t('O que não está incluído')} name="exclusions">
            {props => <textarea {...props} rows={3} maxLength={1000} placeholder={t('Ex.: licenças, remoção de entulho')} value={draft.exclusions} onChange={e => onChange({ exclusions: e.target.value })} />}
          </Field>
          <Field label={t('Observações')} name="notes">
            {props => <textarea {...props} rows={3} maxLength={1000} value={draft.notes} onChange={e => onChange({ notes: e.target.value })} />}
          </Field>
        </section>
      )}

      {draft.mode && (
        <section>
          <h2>{strict ? t('Quem responde') : t('Empreiteiro')}</h2>
          <div className="qr-fields">
            {field('name', 'Nome ou empresa', 80)}
            {field('contact', 'Telefone ou email', 120)}
          </div>
        </section>
      )}
    </div>
  );
}

interface LineProps {
  item: QuoteItem & { ref: string };
  line?: LineDraft;
  onChange: (patch: Partial<LineDraft>) => void;
  error?: string;
  quantityError?: string;
}

function Line({ item, line, onChange, error, quantityError }: LineProps) {
  const { unit, total } = linePair(item, line);
  const changesQuantity = line?.quantity !== undefined;
  const label = `${item.ref} ${item.name}`;

  return (
    <li data-field={`line:${item.id}`} className={line?.excluded ? 'qa-line--out' : undefined}>
      <span className="qr-ref">{item.ref}</span>
      <span>{item.name}</span>
      <strong>{formatQuantity(item.quantity)} {unitLabel(item.unit)}</strong>
      <div className="qa-line">
        {line?.excluded ? (
          <>
            <span>{t('Não incluído')}</span>
            <button type="button" className="qr-link" aria-label={`${t('Incluir')}: ${label}`} onClick={() => onChange({ excluded: false })}>{t('Incluir')}</button>
          </>
        ) : (
          <>
            <div className="qa-line__prices">
              <label>
                <span>{t('Preço por {{unit}} (€)', { unit: unitLabel(item.unit) })}</span>
                <input type="text" inputMode="decimal" maxLength={15} aria-label={`${label}: ${t('Preço un.')}`} aria-invalid={!!error} value={unit} onChange={e => onChange({ basis: 'unit', value: e.target.value })} />
              </label>
              <label>
                <span>{t('Total (€)')}</span>
                <input type="text" inputMode="decimal" maxLength={15} aria-label={`${label}: ${t('Total')}`} aria-invalid={!!error} value={total} onChange={e => onChange({ basis: 'total', value: e.target.value })} />
              </label>
            </div>
            <ErrorText>{error}</ErrorText>
            {changesQuantity && (
              <div className="qa-line__other" data-field={`quantity:${item.id}`}>
                <label>
                  <span>{t('A sua quantidade ({{unit}})', { unit: unitLabel(item.unit) })}</span>
                  <input type="text" inputMode="decimal" maxLength={10} aria-invalid={!!quantityError} value={line.quantity} onChange={e => onChange({ quantity: e.target.value })} />
                </label>
                <label>
                  <span>{t('Porquê (opcional)')}</span>
                  <input type="text" maxLength={300} value={line.note ?? ''} onChange={e => onChange({ note: e.target.value })} />
                </label>
                <ErrorText>{quantityError}</ErrorText>
              </div>
            )}
            <div className="qa-line__links">
              <button type="button" className="qr-link" aria-label={`${t('Não incluo')}: ${label}`} onClick={() => onChange({ excluded: true, value: '', quantity: undefined, note: undefined })}>{t('Não incluo')}</button>
              <button
                type="button"
                className="qr-link"
                aria-label={`${changesQuantity ? t('Usar a quantidade pedida') : t('Outra quantidade')}: ${label}`}
                onClick={() => onChange(changesQuantity ? { quantity: undefined, note: undefined } : { quantity: formatQuantity(item.quantity) })}
              >
                {changesQuantity ? t('Usar a quantidade pedida') : t('Outra quantidade')}
              </button>
            </div>
          </>
        )}
      </div>
    </li>
  );
}

function Field({ label, name, error, children }: { label: string; name: string; error?: string; children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode }) {
  const id = useId();
  return (
    <div className="qr-field" data-field={name}>
      <label htmlFor={id}>{label}</label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': error ? `${id}-error` : undefined })}
      <ErrorText id={`${id}-error`}>{error}</ErrorText>
    </div>
  );
}

function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" className="bw-pill" aria-pressed={active} onClick={onClick}>{children}</button>;
}

function ErrorText({ id, children }: { id?: string; children?: ReactNode }) {
  return children ? <p id={id} className="qr-error">{children}</p> : null;
}
