import { useEffect, useRef } from 'react';
import type { QuoteContent } from '../../types/quoteRequest';
import { t } from '../../i18n';
import { numberedDivisions } from '../../utils/quoteRequest';
import type { ResponseDraft } from '../../utils/quoteResponse';

interface Props {
  content: QuoteContent;
  draft: ResponseDraft;
  page: number;
  onChange: (page: number) => void;
}

/** Nas obras grandes, cada divisão tem a sua página; a última é a das condições. */
export default function DivisionSteps({ content, draft, page, onChange }: Props) {
  const listRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const list = listRef.current;
    const current = list?.children[page] as HTMLElement | undefined;
    if (list && current) list.scrollLeft = current.offsetLeft - (list.clientWidth - current.offsetWidth) / 2;
  }, [page]);

  const divisions = numberedDivisions(content);
  return (
    <nav ref={listRef} className="qa-steps" aria-label={t('Divisões')}>
      {divisions.map((division, i) => {
        const items = division.sections.flatMap(s => s.items);
        const done = items.filter(item => draft.lines[item.id]?.excluded || draft.lines[item.id]?.value.trim()).length;
        return (
          <button key={division.id} type="button" aria-current={page === i ? 'step' : undefined} onClick={() => onChange(i)}>
            {division.title}
            <small>{done === items.length ? `✓ ${t('Preenchida')}` : t('{{done}} de {{total}}', { done, total: items.length })}</small>
          </button>
        );
      })}
      <button type="button" aria-current={page === divisions.length ? 'step' : undefined} onClick={() => onChange(divisions.length)}>
        {t('IVA e condições')}
        <small>{t('Último passo')}</small>
      </button>
    </nav>
  );
}
