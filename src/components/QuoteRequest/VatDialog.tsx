import { useState } from 'react';
import { t } from '../../i18n';
import { draftRate, euros, vatProblem, type ResponseDraft } from '../../utils/quoteResponse';
import type { ContractorProposal } from '../../utils/proposals';
import Dialog from './Dialog';
import VatFields from './VatFields';

interface Props {
  proposal: ContractorProposal;
  /** Já se sabe que os preços são sem IVA; só falta a taxa */
  isExcluded: boolean;
  onSave: (vatIncluded: boolean | null, vatRate: number | null) => Promise<void>;
  onClose: () => void;
}

export default function VatDialog({ proposal, isExcluded, onSave, onClose }: Props) {
  const [draft, setDraft] = useState<Pick<ResponseDraft, 'vat' | 'rate' | 'otherRate'>>({ vat: isExcluded ? 'excluded' : null, rate: null, otherRate: '' });
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    const problem = vatProblem(draft, true);
    if (problem) { setError(problem.message); return; }
    setIsSaving(true);
    try {
      await onSave(draft.vat === 'unknown' ? null : draft.vat === 'included', draft.vat === 'excluded' ? draftRate(draft) : null);
    } catch {
      setError('Não foi possível guardar. Tente novamente.');
      setIsSaving(false);
    }
  };

  return (
    <Dialog
      title={proposal.contractorName}
      intro={t('Indicou {{value}}. Com o IVA, a proposta entra na comparação.', { value: euros(proposal.total) })}
      onClose={onClose}
      footer={<>
        <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isSaving}>{t('Cancelar')}</button>
        <button type="button" className="btn btn-primary" onClick={save} disabled={isSaving}>{isSaving ? t('A guardar…') : t('Guardar')}</button>
      </>}
    >
      <VatFields draft={draft} onChange={patch => { setError(null); setDraft(d => ({ ...d, ...patch })); }} canBeUnknown />
      {error && <p className="qr-error" role="alert">{t(error)}</p>}
    </Dialog>
  );
}
