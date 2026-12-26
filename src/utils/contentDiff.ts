type Value = string | number | boolean | null | undefined;
type Row = Record<string, unknown> & { id: number; key: number | null };

export interface OptionRow extends Row {
  deleted?: boolean;
  value: string;
  label: string;
  next_question_index: string | null;
  parent_option_id: number | null;
  costs: { cost_type: string; value: number; description: string | null }[];
  rules: { rule_type: string; quantity_formula: string | null; description: string | null }[];
  items: { description: string; category: string | null; unit: string | null; order_index: number | null }[];
}

export interface QuestionRow extends Row {
  index: string;
  text: string;
  next_question_index: string | null;
  options: OptionRow[];
}

export interface DivisionRow extends Row {
  prefix: string | null;
  label: string;
}

export interface ContentTree {
  divisions: DivisionRow[];
  questions: QuestionRow[];
}

export interface ContentChange {
  area: string;
  kind: 'novo' | 'alterado' | 'removido';
  title: string;
  details: string[];
}

export interface BrokenLink {
  from: string;
  to: string;
}

const LABELS: Record<string, string> = {
  prefix: 'Prefixo', label: 'Nome', subtitle: 'Subtítulo', icon_type: 'Ícone', bg_color: 'Cor de fundo',
  icon_color: 'Cor do ícone', is_active: 'Visível no site', order_index: 'Ordem', index: 'Número', text: 'Pergunta',
  type: 'Tipo', required: 'Obrigatória', help_text: 'Texto de ajuda', unit: 'Unidade', tip: 'Dica',
  parent_index: 'Pergunta principal', next_question_index: 'Pergunta seguinte', value: 'Valor interno',
  is_final_answer: 'Termina o questionário', is_addon: 'É um extra', addon_info: 'Informação do extra',
};
const COST_LABELS: Record<string, string> = { material: 'Preço do material', labor: 'Preço da mão de obra', overhead: 'Custos indiretos' };

const DIVISION_FIELDS = ['prefix', 'label', 'subtitle', 'icon_type', 'bg_color', 'icon_color', 'is_active', 'order_index'];
const QUESTION_FIELDS = ['index', 'text', 'type', 'required', 'help_text', 'unit', 'tip', 'order_index', 'parent_index', 'next_question_index'];
const OPTION_FIELDS = ['label', 'value', 'next_question_index', 'is_final_answer', 'order_index', 'is_addon', 'addon_info'];

const euro = (n: number) => new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(n);

function show(v: Value): string {
  if (v === null || v === undefined || v === '') return 'vazio';
  if (typeof v === 'boolean') return v ? 'sim' : 'não';
  return `“${v}”`;
}

const same = (a: unknown, b: unknown) => (a ?? '') === (b ?? '');

function fieldChanges(before: Row, after: Row, fields: string[]): string[] {
  return fields
    .filter(f => !same(before[f], after[f]))
    .map(f => `${LABELS[f]}: ${show(before[f] as Value)} → ${show(after[f] as Value)}`);
}

function cost(o: OptionRow, type: string): number {
  return Number(o.costs.find(c => c.cost_type === type)?.value ?? 0);
}

function priceList(o: OptionRow): string {
  const prices = Object.keys(COST_LABELS).filter(t => cost(o, t)).map(t => `${COST_LABELS[t].toLowerCase()} ${euro(cost(o, t))}`);
  return prices.length ? ` (${prices.join(', ')})` : '';
}

function optionChanges(before: OptionRow, after: OptionRow, parents: [string | null, string | null]): string[] {
  const changes = fieldChanges(before, after, OPTION_FIELDS);
  for (const [type, label] of Object.entries(COST_LABELS)) {
    if (cost(before, type) !== cost(after, type)) changes.push(`${label}: ${euro(cost(before, type))} → ${euro(cost(after, type))}`);
  }
  const extra: [string, Value, Value][] = [
    ['Extra da opção', parents[0], parents[1]],
    ['Tipo de quantidade', before.rules[0]?.rule_type, after.rules[0]?.rule_type],
    ['Quantidade', before.rules[0]?.quantity_formula, after.rules[0]?.quantity_formula],
    ['Descrição no orçamento', before.items[0]?.description, after.items[0]?.description],
    ['Categoria no orçamento', before.items[0]?.category, after.items[0]?.category],
    ['Unidade no orçamento', before.items[0]?.unit, after.items[0]?.unit],
  ];
  for (const [label, a, b] of extra) if (!same(a, b)) changes.push(`${label}: ${show(a)} → ${show(b)}`);
  return changes;
}

const active = (q: QuestionRow) => q.options.filter(o => !o.deleted);

function compareQuestionOptions(before: QuestionRow, after: QuestionRow): string[] {
  const old = new Map(active(before).map(o => [o.key, o]));
  const kept = new Set<number | null>();
  const parentLabel = (q: QuestionRow, o: OptionRow) => active(q).find(p => p.id === o.parent_option_id)?.label ?? null;
  const details: string[] = [];
  for (const o of active(after)) {
    const previous = o.key === null ? undefined : old.get(o.key);
    if (!previous) { details.push(`Opção nova: “${o.label}”${priceList(o)}`); continue; }
    kept.add(o.key);
    const changes = optionChanges(previous, o, [parentLabel(before, previous), parentLabel(after, o)]);
    details.push(...changes.map(c => `Opção “${previous.label}” · ${c}`));
  }
  for (const o of old.values()) if (!kept.has(o.key)) details.push(`Opção removida: “${o.label}”`);
  return details;
}

export function compareIndex(a: string, b: string): number {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? -1) - (y[i] ?? -1);
    if (d) return d;
  }
  return 0;
}

export function diffContent(live: ContentTree, draft: ContentTree): ContentChange[] {
  const areaOf = (tree: ContentTree, index: string) => {
    const prefix = index.split('.')[0];
    return tree.divisions.find(d => d.prefix === prefix)?.label ?? `Prefixo ${prefix}`;
  };
  const changes: ContentChange[] = [];

  const liveDivisions = new Map(live.divisions.map(d => [d.key, d]));
  for (const d of draft.divisions) {
    const before = d.key === null ? undefined : liveDivisions.get(d.key);
    if (!before) { changes.push({ area: d.label, kind: 'novo', title: 'Divisão nova', details: [] }); continue; }
    liveDivisions.delete(d.key);
    const details = fieldChanges(before, d, DIVISION_FIELDS);
    if (details.length) changes.push({ area: d.label, kind: 'alterado', title: 'Divisão', details });
  }
  for (const d of liveDivisions.values()) {
    changes.push({ area: d.label, kind: 'removido', title: 'Divisão', details: ['Se tiver orçamentos de clientes, fica oculta em vez de ser apagada.'] });
  }

  const liveQuestions = new Map(live.questions.map(q => [q.key, q]));
  for (const q of [...draft.questions].sort((a, b) => compareIndex(a.index, b.index))) {
    const title = `${q.index} ${q.text}`;
    const area = areaOf(draft, q.index);
    const before = q.key === null ? undefined : liveQuestions.get(q.key);
    if (!before) {
      changes.push({ area, kind: 'novo', title, details: active(q).map(o => `Opção: “${o.label}”${priceList(o)}`) });
      continue;
    }
    liveQuestions.delete(q.key);
    const details = [...fieldChanges(before, q, QUESTION_FIELDS), ...compareQuestionOptions(before, q)];
    if (details.length) changes.push({ area, kind: 'alterado', title, details });
  }
  for (const q of liveQuestions.values()) {
    changes.push({ area: areaOf(live, q.index), kind: 'removido', title: `${q.index} ${q.text}`, details: [] });
  }
  return changes;
}

interface LinkedQuestion {
  index: string;
  next_question_index: string | null;
  options: { deleted?: boolean; next_question_index: string | null }[];
}

/** Ligações "pergunta seguinte" para perguntas que não existem. */
export function brokenLinks(questions: LinkedQuestion[]): BrokenLink[] {
  const existing = new Set(questions.map(q => q.index));
  return questions.flatMap(q =>
    [...new Set([q.next_question_index, ...q.options.filter(o => !o.deleted).map(o => o.next_question_index)])]
      .filter((to): to is string => !!to && !existing.has(to))
      .map(to => ({ from: q.index, to })),
  );
}
