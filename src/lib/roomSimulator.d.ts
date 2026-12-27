export interface RoomState {
  /** m², entre 10 e 50 */
  area: number;
  /** Pé-direito em metros, entre 2,4 e 3,5 */
  altura: number;
  piso: 'Cerâmico' | 'Vinílico' | 'Flutuante' | 'Madeira' | 'Pedra' | null;
  rodape: 'PVC (Standard)' | 'MDF Lacado' | null;
  parede: 'Cerâmico' | 'Pintar' | 'Pedra' | null;
  eletrica: boolean;
  porta: 'baixa' | 'media' | 'alta' | null;
  teto: boolean;
  falso: boolean;
  /** Número de paredes com sanca */
  sancas: number;
  luz: 'Focos' | 'Led' | null;
  movel: 'tv' | 'fechada' | 'aberta' | null;
}

export type RoomFocus = 'geral' | 'piso' | 'rodape' | 'paredes' | 'eletrica' | 'porta' | 'teto' | 'movel';
export type RoomShot = 'pt' | 'rm' | 'rt' | 'ele' | 'por' | 'tf' | 'san' | 'luz' | 'mt';
export type RoomMode = 'maquete' | 'interior';

export class RoomViewer {
  constructor(canvas: HTMLCanvasElement);
  readonly E: { mobile: boolean };
  focus: RoomFocus;
  mode: RoomMode;
  onLost: (() => void) | null;
  build(room: RoomState, warmupPasses?: number): void;
  go(focus: RoomFocus | null, mode?: RoomMode): void;
  /** Mostra de perto o que mudou e volta à vista do tema atual */
  show(shot: RoomShot, value: unknown, room: RoomState): void;
  start(): void;
  dispose(): void;
}
