/**
 * tokens.ts — Design System: Querido
 * "Blueprint encontra lar" — planta de arquitetura com calor humano
 */

export const colors = {
  ink:        '#1a1a18',
  inkSoft:    '#2d2c28',
  paper:      '#ffffff',
  paperWarm:  '#faf7f2',
  paperWarm2: '#f4efe6',
  sand:       '#e6ddd0',
  sandDeep:   '#d8cdbb',
  clay:       '#d97742',
  clayDeep:   '#bd5f2f',
  claySoft:   '#eac3a8',
  stone:      '#8c8378',
  stoneSoft:  '#b3a89c',

  /* backward-compat */
  primary:      '#d97742',
  primaryBg:    'rgba(217,119,66,0.10)',
  primaryHover: '#bd5f2f',

  text: {
    primary:   '#1a1a18',
    secondary: '#8c8378',
    tertiary:  '#b3a89c',
    muted:     '#8c8378',
  },

  border: {
    card:   'rgba(26,26,24,0.22)',
    subtle: 'rgba(26,26,24,0.12)',
    input:  'rgba(26,26,24,0.22)',
  },
} as const;

export const categories = [
  { id: 'sala',         label: 'Sala',           subtitle: 'Pavimentos, revestimentos, carpintaria',   bg: '#e6ddd0', icon: '#1a1a18' },
  { id: 'cozinha',      label: 'Cozinha',         subtitle: 'Bancadas, armários, eletrodomésticos',     bg: '#e6ddd0', icon: '#1a1a18' },
  { id: 'casabanho',    label: 'Casa de banho',   subtitle: 'Loiça, azulejos, canalização',             bg: '#e6ddd0', icon: '#1a1a18' },
  { id: 'pintura',      label: 'Pintura',         subtitle: 'Paredes, tetos e acabamentos',             bg: '#e6ddd0', icon: '#1a1a18' },
  { id: 'pavimentos',   label: 'Pavimentos',      subtitle: 'Madeira, cerâmica, vinílico',              bg: '#e6ddd0', icon: '#1a1a18' },
  { id: 'eletricidade', label: 'Eletricidade',    subtitle: 'Instalações e iluminação',                 bg: '#e6ddd0', icon: '#1a1a18' },
  { id: 'canalizacao',  label: 'Canalização',     subtitle: 'Águas e esgotos',                          bg: '#e6ddd0', icon: '#1a1a18' },
  { id: 'janelas',      label: 'Janelas',         subtitle: 'PVC, alumínio, vidros duplos',             bg: '#e6ddd0', icon: '#1a1a18' },
  { id: 'jardim',       label: 'Jardim',          subtitle: 'Relvado, rega e exterior',                 bg: '#e6ddd0', icon: '#1a1a18' },
  { id: 'outros',       label: 'Outros',          subtitle: 'Conte-nos o que precisa',                  bg: '#e6ddd0', icon: '#1a1a18' },
] as const;

export type CategoryId = typeof categories[number]['id'];

export const radius = {
  card:      '3px',
  icon:      '3px',
  button:    '3px',
  input:     '3px',
  badge:     '999px',
  badgeSm:   '3px',
  progress:  '3px',
} as const;

export const fontSize = {
  hero:      'clamp(40px,5.6vw,70px)',
  h1:        'clamp(30px,4vw,46px)',
  h2:        '28px',
  cardTitle: '18px',
  body:      '17px',
  bodySm:    '15px',
  label:     '12px',
  badge:     '11px',
  footer:    '12px',
} as const;

export const spacing = {
  1:  '4px',
  2:  '8px',
  3:  '12px',
  4:  '16px',
  5:  '20px',
  6:  '24px',
  8:  '32px',
  10: '40px',
  12: '48px',
  16: '64px',
  22: '88px',
} as const;

export const layout = {
  maxWidth:    '1240px',
  paddingX:    '80px',
  paddingXSm:  '24px',
  sectionPadY: '96px',
  cardGap:     '10px',
  cardPadding: '22px',
  iconSize:    '44px',
} as const;
