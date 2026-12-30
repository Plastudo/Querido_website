import type { ResponseDraft } from '../../utils/quoteResponse';
import { t } from '../../i18n';

type VatDraft = Pick<ResponseDraft, 'vat' | 'rate' | 'otherRate'>;

interface Props {
  draft: VatDraft;
  onChange: (patch: Partial<VatDraft>) => void;
  canBeUnknown: boolean;
  vatError?: string;
  rateError?: string;
}

export default function VatFields({ draft, onChange, canBeUnknown, vatError, rateError }: Props) {
  const pill = <K extends keyof VatDraft>(key: K, value: VatDraft[K], label: string) => (
    <button type="button" className="bw-pill" aria-pressed={draft[key] === value} onClick={() => onChange({ [key]: value })}>{label}</button>
  );
  return (
    <div className="qa-vat">
      <div role="group" aria-label={t('Os preços incluem IVA?')} data-field="vat">
        <span className="qa-label">{t('Os preços incluem IVA?')}</span>
        <div className="qr-choices">
          {pill('vat', 'excluded', t('Não, são sem IVA'))}
          {pill('vat', 'included', t('Sim, com IVA'))}
          {canBeUnknown && pill('vat', 'unknown', t('Não sei'))}
        </div>
        {vatError && <p className="qr-error">{vatError}</p>}
      </div>
      {(draft.vat === 'excluded' || (draft.vat === 'included' && !canBeUnknown)) && (
        <div role="group" aria-label={t('Taxa de IVA')} data-field="rate">
          <span className="qa-label">{t('Taxa de IVA')}</span>
          <div className="qr-choices">
            {pill('rate', '6', '6 %')}
            {pill('rate', '23', '23 %')}
            {pill('rate', 'other', t('Outra'))}
            {canBeUnknown && pill('rate', 'unknown', t('Ainda não sei'))}
            {draft.rate === 'other' && (
              <input className="qa-rate" type="text" inputMode="decimal" maxLength={5} aria-label={t('Taxa de IVA, em percentagem')} placeholder="%" value={draft.otherRate} onChange={e => onChange({ otherRate: e.target.value })} />
            )}
          </div>
          {rateError && <p className="qr-error">{rateError}</p>}
        </div>
      )}
    </div>
  );
}
