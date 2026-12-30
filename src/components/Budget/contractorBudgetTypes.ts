/** One line item (alínea) of the system's budget for a division, used both to
 *  render the contractor input form and to build the comparison table/chart. */
export interface DivisionAlinea {
  optionId: number;
  sectionTitle: string;
  name: string;
  unit: string;
  systemQuantity: number;
  systemUnitPrice: number;
  systemTotal: number;
}

export interface ProposalDivision {
  /** ProjectDivision.id */
  id: string;
  label: string;
  icon?: string;
  items: DivisionAlinea[];
}
