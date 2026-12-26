import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import type { ContentSource } from '../services/questionnaireService';

export interface Division {
  id: number;
  prefix: string | null;
  label: string;
  subtitle: string;
  icon_type: string;
  bg_color: string;
  icon_color: string;
  is_active: boolean;
  order_index: number;
}

export function useDivisions(source: ContentSource = 'live') {
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const query = source === 'draft'
      ? supabase.from('draft_divisions').select('*').eq('deleted', false)
      : supabase.from('divisions').select('*');
    query
      .eq('is_active', true)
      .order('order_index')
      .then(({ data }) => {
        if (data) setDivisions(data as Division[]);
        setIsLoading(false);
      });
  }, [source]);

  return { divisions, isLoading };
}
