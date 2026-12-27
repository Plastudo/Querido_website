import { useEffect, type RefObject } from 'react';

const FROM = { opacity: 0, transform: 'translateY(32px)' };
const TIMING: KeyframeAnimationOptions = { duration: 700, easing: 'cubic-bezier(.2, .7, .2, 1)', fill: 'backwards' };
const STAGGER = 80;

/**
 * Faz entrar suavemente, uma única vez, os elementos que ainda estão abaixo do ecrã.
 * A animação fica em pausa até lá chegar; sem ela, os elementos estão simplesmente visíveis.
 */
export function useRevealOnScroll(root: RefObject<HTMLElement | null>, selector: string, contentKey: string) {
  useEffect(() => {
    if (!root.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const animations = new Map<Element, Animation>();
    const observer = new IntersectionObserver(entries => {
      let order = 0;
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        const animation = animations.get(target);
        animation?.effect?.updateTiming({ delay: order++ * STAGGER });
        animation?.play();
        observer.unobserve(target);
      }
    }, { rootMargin: '0px 0px -10% 0px' });

    for (const element of root.current.querySelectorAll(selector)) {
      if (element.getBoundingClientRect().top < window.innerHeight) continue;
      const animation = element.animate([FROM, {}], TIMING);
      animation.pause();
      animations.set(element, animation);
      observer.observe(element);
    }

    return () => {
      observer.disconnect();
      animations.forEach(animation => animation.cancel());
    };
  }, [root, selector, contentKey]);
}
