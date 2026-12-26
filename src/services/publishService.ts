import { supabase } from '../lib/supabase';
import type { ContentTree } from '../utils/contentDiff';

export interface ContentVersion {
  id: number;
  replaced_at: string;
  replaced_by: string | null;
  reason: 'publish' | 'restore';
}

const DIVISION = 'prefix, label, subtitle, icon_type, bg_color, icon_color, is_active, order_index';
const QUESTION = 'index, text, type, required, help_text, unit, tip, order_index, parent_index, next_question_index';
const OPTION = 'value, label, next_question_index, is_final_answer, order_index, is_addon, addon_info, parent_option_id';
const COST = 'cost_type, value, description';
const RULE = 'rule_type, quantity_formula, description';
const ITEM = 'description, category, unit, order_index';

/** Site (`live`) ou rascunho, na mesma forma: `key` é o id no site, ou null se ainda não foi publicado. */
export async function fetchContent(source: 'live' | 'draft'): Promise<ContentTree> {
  const [divisions, questions] = await Promise.all(source === 'live'
    ? [
        supabase.from('divisions').select(`id, key:id, ${DIVISION}`),
        supabase.from('questions').select(`id, key:id, ${QUESTION},
          options ( id, key:id, ${OPTION}, costs ( ${COST} ), rules:question_rules ( ${RULE} ), items:budget_items ( ${ITEM} ) )`),
      ]
    : [
        supabase.from('draft_divisions').select(`id, key:live_id, ${DIVISION}`).eq('deleted', false),
        supabase.from('draft_questions').select(`id, key:live_id, ${QUESTION},
          options:draft_options ( id, key:live_id, deleted, ${OPTION}, costs:draft_costs ( ${COST} ), rules:draft_question_rules ( ${RULE} ), items:draft_budget_items ( ${ITEM} ) )`)
          .eq('deleted', false),
      ]);
  if (divisions.error) throw new Error(divisions.error.message);
  if (questions.error) throw new Error(questions.error.message);
  return { divisions: divisions.data, questions: questions.data } as unknown as ContentTree;
}

export async function fetchVersions(): Promise<ContentVersion[]> {
  const { data, error } = await supabase
    .from('content_versions')
    .select('id, replaced_at, replaced_by, reason')
    .order('id', { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);
  return (data ?? []) as ContentVersion[];
}

async function call(name: string, args?: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
}

export const publishDrafts = () => call('publish_content');
export const discardDrafts = () => call('discard_drafts');
export const restoreVersion = (id: number) => call('restore_content_version', { version_id: id });
