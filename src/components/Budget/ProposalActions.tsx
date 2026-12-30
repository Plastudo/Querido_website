import { t } from '../../i18n';

export interface ProposalActionsProps {
  onSetVat?: () => void;
  onDelete: () => void;
}

/** Em telemóvel a lista não tem botões: o que se faz com a proposta está dentro dela. */
export default function ProposalActions({ onSetVat, onDelete }: ProposalActionsProps) {
  return (
    <div className="bw-inside">
      {onSetVat && <button type="button" className="bw-pill" onClick={onSetVat}>{t('Indicar IVA')}</button>}
      <button type="button" className="bw-pill bw-inside__delete" onClick={onDelete}>{t('Eliminar proposta')}</button>
    </div>
  );
}
