import type { RoomFocus, RoomShot, RoomState } from '../lib/roomSimulator';
import type { QuestionnaireAnswer } from '../types/questionnaire';

type Answers = Record<string, QuestionnaireAnswer>;

export const AREA_LIMITS = { min: 10, max: 50, example: 20 };
export const HEIGHT_LIMITS = { min: 2.4, max: 3.5, example: 2.7 };

const FLOORS: Record<string, RoomState['piso']> = { ceramic: 'Cerâmico', vinyl: 'Vinílico', floating: 'Flutuante', wood: 'Madeira' };
const SKIRTINGS: Record<string, RoomState['rodape']> = { pvc: 'PVC (Standard)', mdf: 'MDF Lacado' };
const WALLS: Record<string, RoomState['parede']> = { ceramic: 'Cerâmico', paint: 'Pintar', stone: 'Pedra' };
const DOORS: Record<string, RoomState['porta']> = { Low: 'baixa', Medium: 'media', High: 'alta' };
const COVES: Record<string, number> = { '1_parede': 1, '2_paredes': 2, '3_paredes': 3, perimetro: 4 };
const LIGHTS: Record<string, RoomState['luz']> = { spots: 'Focos', led: 'Led' };
const FURNITURE: Record<string, RoomState['movel']> = { tv_stand: 'tv', closed_shelf: 'fechada', open_shelf: 'aberta' };

const FOCUS: Record<string, RoomFocus> = {
  '1.1': 'piso', '1.2': 'rodape', '1.3': 'paredes', '1.4': 'eletrica', '1.5': 'porta', '1.6': 'teto', '1.7': 'movel',
};

/** Valor da opção principal; com extras, a resposta é um array em JSON. */
function choice(answers: Answers, index: string): string | undefined {
  const answer = answers[index];
  if (answer === undefined) return undefined;
  try {
    const parsed = JSON.parse(String(answer));
    if (Array.isArray(parsed)) return String(parsed[0]);
  } catch { /* valor simples */ }
  return String(answer);
}

const positive = (answer: QuestionnaireAnswer | undefined) => {
  const value = Number(answer);
  return value > 0 ? value : null;
};

const clamp = (value: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, value));

export const roomArea = (answers: Answers) => positive(answers['1.1.1']);
export const roomHeight = (answers: Answers) => positive(answers['1.3.1']);

/** Traduz as respostas do questionário da Sala (prefixo 1) para a sala do simulador. */
export function roomFromAnswers(answers: Answers): RoomState {
  const pick = <T,>(map: Record<string, T>, index: string): T | null => map[choice(answers, index) ?? '-'] ?? null;
  const floor = choice(answers, '1.1');
  const sanded = floor === '' ? 'Madeira' : floor === 'afagar pedra' ? 'Pedra' : null;

  return {
    area: clamp(roomArea(answers) ?? AREA_LIMITS.example, AREA_LIMITS),
    altura: clamp(roomHeight(answers) ?? HEIGHT_LIMITS.example, HEIGHT_LIMITS),
    piso: sanded ?? pick(FLOORS, '1.1.2'),
    rodape: pick(SKIRTINGS, '1.2'),
    parede: pick(WALLS, '1.3.2'),
    eletrica: choice(answers, '1.4') === 'yes',
    porta: pick(DOORS, '1.5.1'),
    teto: choice(answers, '1.6') === 'yes',
    falso: choice(answers, '1.6.1') === 'yes',
    sancas: pick(COVES, '1.6.2') ?? 0,
    luz: pick(LIGHTS, '1.6.3'),
    movel: pick(FURNITURE, '1.7.1'),
  };
}

export const focusOf = (questionIndex: string | undefined): RoomFocus =>
  FOCUS[questionIndex?.split('.').slice(0, 2).join('.') ?? ''] ?? 'geral';

const SHOTS: [keyof RoomState, RoomShot][] = [
  ['piso', 'pt'], ['rodape', 'rm'], ['parede', 'rt'], ['eletrica', 'ele'], ['porta', 'por'],
  ['falso', 'tf'], ['sancas', 'san'], ['luz', 'luz'], ['movel', 'mt'],
];

/** O trabalho acrescentado entre duas versões da sala, para a câmara o mostrar de perto. */
export function addedWork(before: RoomState, after: RoomState): { shot: RoomShot; value: unknown } | null {
  const added = SHOTS.find(([key]) => after[key] && after[key] !== before[key]);
  return added ? { shot: added[1], value: after[added[0]] } : null;
}
