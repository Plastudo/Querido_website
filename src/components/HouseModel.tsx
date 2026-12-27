import { useEffect, useRef } from 'react';
import { t } from '../i18n';

export default function HouseModel() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = ref.current;
    if (!container) return;
    let cancelled = false;
    let unmount: (() => void) | undefined;

    // Montar a maquete bloqueia a página por instantes: no telemóvel carrega na abertura, para não travar o deslize entre ecrãs
    const rootMargin = window.matchMedia('(max-width: 480px)').matches ? '3000px 0px' : '600px 0px';
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      observer.disconnect();
      import('../lib/houseModel')
        .then(({ mountHouseModel }) => {
          if (!cancelled) unmount = mountHouseModel(container);
        })
        .catch(error => console.error('Maquete indisponível', error));
    }, { rootMargin });
    observer.observe(container);

    return () => {
      cancelled = true;
      observer.disconnect();
      unmount?.();
    };
  }, []);

  return (
    <div
      ref={ref}
      className="house-model"
      role="img"
      aria-label={t('Maquete de um apartamento de dois pisos que se abre e fecha, mostrando as divisões por dentro.')}
    />
  );
}
