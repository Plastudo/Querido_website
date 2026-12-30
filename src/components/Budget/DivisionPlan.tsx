import FloorPlan from '../FloorPlan';

/** A planta que a divisão tem na página inicial. Sem `icon`, guarda só o lugar enquanto os tipos carregam. */
export default function DivisionPlan({ icon }: { icon?: string }) {
  return <span className="bw-plan">{icon && <FloorPlan type={icon} />}</span>;
}
