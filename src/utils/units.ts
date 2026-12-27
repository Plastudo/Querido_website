import { t } from '../i18n';
import type { Unit } from '../types';

export const UNIT_LABEL: Record<Unit, string> = { m2: 'm²', ml: 'ml', m3: 'm³', un: 'un', hr: 'h', vb: 'vb' };

export const unitLabel = (unit: string): string => t(UNIT_LABEL[unit as Unit] ?? unit);

export const UNIT_OPTIONS: { value: Unit; label: string }[] = [
  { value: 'm2', label: 'm² (área)' },
  { value: 'ml', label: 'ml (metro linear)' },
  { value: 'un', label: 'un (peça)' },
  { value: 'vb', label: 'vb (preço fechado)' },
  { value: 'hr', label: 'h (hora)' },
  { value: 'm3', label: 'm³ (volume)' },
];
