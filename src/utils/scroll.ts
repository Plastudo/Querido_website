import { flushSync } from 'react-dom';

const isPhone = () => window.matchMedia('(max-width: 767.98px)').matches;
const behavior = (): ScrollBehavior => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

/**
 * Abre ou fecha um cartão sem a página saltar: o cabeçalho tocado fica debaixo do dedo
 * e depois desliza até ao topo. As distâncias às barras fixas estão no CSS (`scroll-margin`).
 */
export function changeInPlace(card: HTMLElement | null, change: () => void, opens: boolean, { phoneOnly = true } = {}) {
  const head = card?.firstElementChild;
  if (!card || !head || (phoneOnly && !isPhone())) { change(); return; }
  const before = head.getBoundingClientRect().top;
  flushSync(change);
  const shift = head.getBoundingClientRect().top - before;
  window.scrollBy(0, shift);
  if (!isPhone()) card.closest('.bw-main')?.scrollBy(0, shift);
  card.scrollIntoView({ block: opens ? 'start' : 'nearest', behavior: behavior() });
}

/** Mostra o que a ação do utilizador fez aparecer noutro sítio da página. */
export function changeAndShow(change: () => void, selector: string, { block = 'nearest', jumps = false }: { block?: ScrollLogicalPosition; jumps?: boolean } = {}) {
  if (!isPhone()) { change(); return; }
  flushSync(change);
  const target = document.querySelector(selector);
  if (target) target.scrollIntoView({ block, behavior: jumps ? 'auto' : behavior() });
  else if (jumps) window.scrollTo(0, 0);
}
