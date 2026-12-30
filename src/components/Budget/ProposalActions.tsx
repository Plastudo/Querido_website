import { t } from '../../i18n';

export interface ProposalActionsProps {
  onDownload?: () => void;
  onDelete: () => void;
}

/** Em telemóvel a lista não tem botões: o que se faz com a proposta está dentro dela. */
export default function ProposalActions({ onDownload, onDelete }: ProposalActionsProps) {
  return (
    <div className="bw-inside">
      {onDownload && <button type="button" className="bw-pill" onClick={onDownload}>{t('Descarregar anexo')}</button>}
      <button type="button" className="bw-pill bw-inside__delete" onClick={onDelete}>{t('Eliminar proposta')}</button>
    </div>
  );
}
