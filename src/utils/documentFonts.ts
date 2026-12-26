import body400 from '../assets/fonts/HankenGrotesk-400.ttf';
import body600 from '../assets/fonts/HankenGrotesk-600.ttf';
import body700 from '../assets/fonts/HankenGrotesk-700.ttf';
import display600 from '../assets/fonts/SpaceGrotesk-600.ttf';
import display700 from '../assets/fonts/SpaceGrotesk-700.ttf';
import type { DocFont, Measure } from './budgetDocument';

const URLS: Record<DocFont, string> = { body400, body600, body700, display600, display700 };

export type FontFiles = Record<DocFont, ArrayBuffer>;

const familyOf = (font: DocFont) => `pdf-${font}`;

export const fontStack = (font: DocFont) =>
  `${familyOf(font)}, var(--font-${font.startsWith('body') ? 'body' : 'display'})`;

let pending: Promise<FontFiles> | null = null;

/** Os mesmos ficheiros servem a pré-visualização e o PDF, para os dois saírem iguais. */
export function loadDocumentFonts(): Promise<FontFiles> {
  pending ??= Promise.all(
    (Object.keys(URLS) as DocFont[]).map(async font => {
      const res = await fetch(URLS[font]);
      if (!res.ok) throw new Error(`Tipo de letra indisponível: ${font}`);
      const file = await res.arrayBuffer();
      document.fonts.add(await new FontFace(familyOf(font), file.slice(0)).load());
      return [font, file] as const;
    }),
  )
    .then(entries => Object.fromEntries(entries) as FontFiles)
    .catch(error => { pending = null; throw error; });
  return pending;
}

const context = document.createElement('canvas').getContext('2d');

export const measureText: Measure = (text, font, size, spacing = 0) => {
  if (!context) return text.length * size * 0.55;
  context.font = `${size}px ${familyOf(font)}, sans-serif`;
  return context.measureText(text).width + spacing * text.length;
};
