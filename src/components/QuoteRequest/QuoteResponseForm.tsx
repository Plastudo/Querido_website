import { useId, type ReactNode } from 'react';
import { parseAmount } from '../../utils/numbers';
import type { QuoteContent, QuoteItem } from '../../types/quoteRequest';
import type { Attachment } from '../../types/questionnaire';
import { t } from '../../i18n';
import { numberedDivisions } from '../../utils/quoteRequest';
import { formatQuantity } from '../../utils/numbers';
import { linePair, type DraftError, type LineDraft, type ResponseDraft } from '../../utils/quoteResponse';
import { unitLabel } from '../../utils/units';
import AttachmentField from '../Budget/AttachmentField';
import VatFields from '../Budget/VatFields';

const MODES = [
  { value: 'lines', title: 'Preço por linha', text: 'Um preço para cada trabalho. É o mais fácil de comparar.' },
  { value: 'global', title: 'Preço global', text: 'Um valor para a obra toda ou para cada divisão.' },
  { value: 'pdf', title: 'O meu PDF', text: 'Anexa o seu documento e indica o total.' },
] as const;

interface Props {
  content: QuoteContent;
  draft: ResponseDraft;
  onChange: (patch: Partial<ResponseDraft>) => void;
  attachment: File | Attachment | null;
  onAttachmentChange: (file: File | null) => void;
  errors: DraftError[];
  /** O empreiteiro tem de indicar o IVA; o cliente pode não o saber */
  strict: boolean;
  /** Nas obras grandes, só a divisão desta página; depois da última, o IVA e as condições */
  page?: number;
  steps?: ReactNode;
}

const EMPTY_LINE: LineDraft = { basis: 'unit', value: '' };

/** Resposta a um pedido: preenchida pelo empreiteiro no link, ou revista pelo cliente a partir de um PDF. */
export default function QuoteResponseForm({ content, draft, onChange, attachment, onAttachmentChange, errors, strict, page, steps }: Props) {
  const errorOf = (field: string) => {
    const found = errors.find(e => e.field === field);
    return found && t(found.message);
  };
  const setLine = (id: string, patch: Partial<LineDraft>) =>
    onChange({ lines: { ...draft.lines, [id]: { ...EMPTY_LINE, ...draft.lines[id], ...patch } } });
  const setExtra = (index: number, patch: Partial<ResponseDraft['extras'][number]>) =>
    onChange({ extras: draft.extras.map((e, i) => (i === index ? { ...e, ...patch } : e)) });

  const extrasOf = (hint: string, divisionId?: string) => (
    <>
      <h4>{t('Não está incluído no pedido')}</h4>
      {!draft.extras.some(e => e.divisionId === divisionId) && <p className="qr-hint">{hint}</p>}
      {draft.extras.map((extra, i) => extra.divisionId === divisionId && (
        <div key={i} className="qa-extra" data-field={`extra:${i}`}>
          <label>
            <span>{t('Descrição')}</span>
            <input type="text" maxLength={200} autoFocus={!extra.name && !extra.total} aria-invalid={!!errorOf(`extra:${i}`) && !extra.name.trim()} value={extra.name} onChange={e => setExtra(i, { name: e.target.value })} />
          </label>
          <label>
            <span>{t('Valor (€)')}</span>
            <input type="text" inputMode="decimal" maxLength={15} aria-invalid={!!errorOf(`extra:${i}`) && parseAmount(extra.total) === null} value={extra.total} onChange={e => setExtra(i, { total: e.target.value })} />
          </label>
          <button type="button" className="qr-link" aria-label={`${t('Retirar')}: ${extra.name || i + 1}`} onClick={() => onChange({ extras: draft.extras.filter((_, j) => j !== i) })}>{t('Retirar')}</button>
          <ErrorText>{errorOf(`extra:${i}`)}</ErrorText>
        </div>
      ))}
      {draft.extras.length < 50 && (
        <button type="button" className="bw-more" onClick={() => onChange({ extras: [...draft.extras, { divisionId, name: '', total: '' }] })}>
          <span><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></span>
          {t('Adicionar alínea')}
        </button>
      )}
    </>
  );

  const question = strict ? t('Como quer responder?') : t('Tipo de preço');
  const divisions = numberedDivisions(content);
  const firstItem = divisions[0]?.sections[0]?.items[0]?.id;
  const isLastPage = page === undefined || page === divisions.length;
  const asksByDivision = draft.mode === 'global' && divisions.length > 1;
  const field = (key: 'name' | 'contact' | 'duration' | 'start' | 'validity', label: string, maxLength: number, placeholder = '') => (
    <Field label={t(label)} name={key} error={errorOf(key)}>
      {props => <input {...props} type="text" maxLength={maxLength} placeholder={placeholder && t(placeholder)} value={draft[key]} onChange={e => onChange({ [key]: e.target.value })} />}
    </Field>
  );

  return (
    <div className="qa">
      {!page && <section data-field="mode">
        <div className="qa-modes" role="radiogroup" aria-label={question}>
          {MODES.filter(m => strict || m.value !== 'pdf').map(m => (
            <button key={m.value} type="button" role="radio" aria-checked={draft.mode === m.value} onClick={() => onChange({ mode: m.value })}>
              {t(m.title)}
            </button>
          ))}
        </div>
        {draft.mode !== 'lines' && draft.mode && <p className="qr-hint">{t(MODES.find(m => m.value === draft.mode)!.text)}</p>}
        <ErrorText>{errorOf('mode')}</ErrorText>
      </section>}

      {steps}

      {draft.mode && (
        <section data-field="prices">
          {page === undefined && <h2>{t('Preços')}</h2>}

          {draft.mode === 'lines' && (
            <>
              {!page && <p className="qr-hint">{t('Preencha um dos campos: o outro é calculado. Sem preço, o trabalho segue como não incluído.')}</p>}
              {!page && <ErrorText>{errorOf('prices')}</ErrorText>}
              {divisions.filter((_, i) => page === undefined || i === page).map(division => (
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
                            isMissing={item.id === firstItem && !!errorOf('prices')}
                            error={errorOf(`line:${item.id}`)}
                            quantityError={errorOf(`quantity:${item.id}`)}
                          />
                        ))}
                      </ul>
                    </div>
                  ))}
                  {extrasOf(t('Falta algum trabalho? Acrescente-o com o seu preço: soma ao total.'), division.id)}
                </div>
              ))}
              {isLastPage && (divisions.length > 1 || draft.extras.some(e => !e.divisionId)) && (
                <div className="qr-division qa-division">
                  <h3>{t('Toda a obra')}</h3>
                  {extrasOf(t('Custos que não são de uma só divisão, como licenças ou estaleiro. Somam ao total.'))}
                </div>
              )}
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

          {isLastPage && <VatFields draft={draft} onChange={onChange} canBeUnknown={!strict} vatError={errorOf('vat')} rateError={errorOf('rate')} />}
        </section>
      )}

      {draft.mode && isLastPage && (
        <section>
          <h2>{strict ? t('Quem responde') : t('Empreiteiro')}</h2>
          <div className="qr-fields">
            {field('name', 'Nome ou empresa', 80)}
            {!strict && field('contact', 'Telefone ou email', 120)}
          </div>
        </section>
      )}
      {draft.mode && isLastPage && (
        <section>
          <h2>{t('Condições')} <small>{t('opcional')}</small></h2>
          <div className="qr-fields qa-terms">
            {field('duration', 'Prazo de execução', 120, 'Ex.: 3 semanas')}
            {field('start', 'Data de início possível', 80, 'Ex.: março')}
            {field('validity', 'Validade da proposta', 80, 'Ex.: 30 dias')}
          </div>
          <Field label={t('Observações')} name="notes">
            {props => <textarea placeholder={t('Ex.: não inclui pintura nem mudança de canalização')} {...props} rows={1} maxLength={1000} value={draft.notes} onChange={e => onChange({ notes: e.target.value })} />}
          </Field>
        </section>
      )}

    </div>
  );
}

interface LineProps {
  item: QuoteItem & { ref: string };
  line?: LineDraft;
  onChange: (patch: Partial<LineDraft>) => void;
  isMissing: boolean;
  error?: string;
  quantityError?: string;
}

function Line({ item, line, onChange, isMissing, error, quantityError }: LineProps) {
  const { unit, total } = linePair(item, line);
  const changesQuantity = line?.quantity !== undefined;
  const label = `${item.ref} ${item.name}`;
  const isLump = item.unit === 'vb' && item.quantity === 1 && !changesQuantity;

  return (
    <li data-field={`line:${item.id}`} className={line?.excluded ? 'qa-line--out' : undefined}>
      <span className="qr-ref">{item.ref}</span>
      <span>{item.name}</span>
      {!isLump && <strong>{formatQuantity(item.quantity)} {unitLabel(item.unit)}</strong>}
      <div className="qa-line">
        {line?.excluded ? (
          <>
            <span>{t('Não incluído')}</span>
            <button type="button" className="qr-link" aria-label={`${t('Incluir')}: ${label}`} onClick={() => onChange({ excluded: false })}>{t('Incluir')}</button>
          </>
        ) : (
          <>
            <div className="qa-line__prices">
              {!isLump && <label>
                <span>{t('Preço por {{unit}} (€)', { unit: unitLabel(item.unit) })}</span>
                <input type="text" inputMode="decimal" maxLength={15} aria-label={`${label}: ${t('Preço un.')}`} aria-invalid={isMissing || !!error} value={unit} onChange={e => onChange({ basis: 'unit', value: e.target.value })} />
              </label>}
              <label>
                <span>{isLump ? t('Preço (€)') : t('Total (€)')}</span>
                <input type="text" inputMode="decimal" maxLength={15} aria-label={`${label}: ${isLump ? t('Preço') : t('Total')}`} aria-invalid={isMissing || !!error} value={total} onChange={e => onChange({ basis: 'total', value: e.target.value })} />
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
              {!isLump && <button
                type="button"
                className="qr-link"
                aria-label={`${changesQuantity ? t('Usar a quantidade pedida') : t('Outra quantidade')}: ${label}`}
                onClick={() => onChange(changesQuantity ? { quantity: undefined, note: undefined } : { quantity: formatQuantity(item.quantity) })}
              >
                {changesQuantity ? t('Usar a quantidade pedida') : t('Outra quantidade')}
              </button>}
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
