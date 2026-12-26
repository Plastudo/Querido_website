import { useEffect, useState } from 'react';
import { fetchQuestionnaire } from '../services/questionnaireService';
import type { LiveBudget } from '../types/questionnaire';
import { answersToHistory, buildBudget } from './useSupabaseQuestionnaire';

export const EXAMPLE_PREFIX = '3';
export const EXAMPLE_AREA = 4;
export const EXAMPLE_LINES = 9;

const ANSWERS = {
  '3.1': EXAMPLE_AREA,
  '3.2': 'new_ceramic',
  '3.3': 'full_tiles',
  '3.3.1': 2.5,
  '3.4': JSON.stringify([
    'new_toilet_builtin', 'new_washbasin', 'new_torneira',
    'new_base', 'new_resguardo', 'new_chuveiro',
  ]),
  '3.6': 'full_replumbing',
};

/** Orçamento de exemplo com os preços publicados: `undefined` enquanto carrega, `null` se não ficar completo. */
export function useExampleBudget(enabled: boolean): LiveBudget | null | undefined {
  const [budget, setBudget] = useState<LiveBudget | null>();

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetchQuestionnaire(EXAMPLE_PREFIX)
      .then(questions => {
        const result = buildBudget(questions, answersToHistory(ANSWERS));
        const lines = result.categories.reduce((n, c) => n + c.items.length, 0);
        if (!cancelled) setBudget(lines === EXAMPLE_LINES ? result : null);
      })
      .catch(() => { if (!cancelled) setBudget(null); });
    return () => { cancelled = true; };
  }, [enabled]);

  return budget;
}
