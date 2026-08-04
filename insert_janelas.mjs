import { createClient } from '@supabase/supabase-js';

const sb = createClient(
  'https://sqzcumdwxugsylsuijgw.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxemN1bWR3eHVnc3lsc3Vpamd3Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3OTEzNDAwMCwiZXhwIjoyMDk0NzEwMDAwfQ.RLYhK2ktmxAaj14NPnLqRD5FP69AdxtlqBdsobvZank'
);

// ── 1. Apagar perguntas antigas de janelas (prefix 8) ─────────────────────────
const { data: old } = await sb.from('questions').select('id').like('index', '8.%');
if (old?.length) {
  await sb.from('questions').delete().in('id', old.map(q => q.id));
  console.log(`✓ ${old.length} perguntas antigas apagadas`);
}

// ── 2. Criar Q8.1 — Material ──────────────────────────────────────────────────
const { data: q1, error: e1 } = await sb.from('questions').insert({
  index: '8.1', text: 'Que tipo de caixilharia pretende?', type: 'choice',
  required: true, order_index: 1, parent_index: '8',
  help_text: '**PVC:** Económico, boa isolamento, baixa manutenção.\n\n**Alumínio:** Mais elegante e durável, maior variedade de cores.\n\n**Madeira:** Aspeto clássico, requer mais manutenção.',
}).select('id').single();
if (e1) throw new Error(e1.message);
console.log('✓ Q8.1 criada');

const matOptions = [
  { value: 'pvc',      label: 'PVC',      order_index: 1, next_question_index: '8.2' },
  { value: 'aluminio', label: 'Alumínio', order_index: 2, next_question_index: '8.2' },
  { value: 'madeira',  label: 'Madeira',  order_index: 3, next_question_index: '8.2' },
];
for (const o of matOptions) {
  await sb.from('options').insert({ question_id: q1.id, ...o, is_final_answer: false, is_addon: false, addon_info: null, parent_option_id: null });
}
console.log('  └ 3 opções de material');

// ── 3. Criar Q8.2 — Counter de janelas ───────────────────────────────────────
const { data: q2, error: e2 } = await sb.from('questions').insert({
  index: '8.2', text: 'Selecione as janelas a instalar', type: 'counter',
  required: true, order_index: 2, parent_index: '8',
  help_text: 'Indique quantas janelas de cada dimensão pretende. Preços incluem material e mão-de-obra para PVC com vidro duplo.',
}).select('id').single();
if (e2) throw new Error(e2.message);
console.log('✓ Q8.2 counter criada');

// Janelas standard: [valor, label, material€, mão-de-obra€, estore_mat€, estore_mo€]
const sizes = [
  { value: 'jan_60x90',   label: 'Janela 60×90cm',            mat: 80,  mo: 100, emat: 55,  emo: 25 },
  { value: 'jan_100x120', label: 'Janela 100×120cm',           mat: 130, mo: 110, emat: 75,  emo: 25 },
  { value: 'jan_120x120', label: 'Janela dupla 120×120cm',     mat: 160, mo: 120, emat: 90,  emo: 30 },
  { value: 'jan_150x120', label: 'Janela dupla 150×120cm',     mat: 210, mo: 130, emat: 110, emo: 30 },
  { value: 'jan_200x210', label: 'Porta de varanda 200×210cm', mat: 430, mo: 200, emat: 150, emo: 40 },
];

for (const [i, s] of sizes.entries()) {
  // Opção principal (janela)
  const { data: opt, error: oe } = await sb.from('options').insert({
    question_id: q2.id, value: s.value, label: s.label,
    order_index: (i + 1) * 2 - 1, is_final_answer: true,
    is_addon: false, addon_info: null, parent_option_id: null,
    next_question_index: null,
  }).select('id').single();
  if (oe) throw new Error(`Opção ${s.label}: ${oe.message}`);

  // Custos da janela
  await sb.from('costs').insert([
    { option_id: opt.id, cost_type: 'material', value: s.mat },
    { option_id: opt.id, cost_type: 'labor',    value: s.mo  },
  ]);
  await sb.from('question_rules').insert({ option_id: opt.id, rule_type: 'fixed', quantity_formula: '1' });
  await sb.from('budget_items').insert({
    option_id: opt.id, description: s.label, category: 'Janelas', order_index: (i + 1) * 2 - 1,
  });

  // Opção estore (add-on ligado a esta janela)
  const addonValue = s.value + '_estore';
  const { data: addon, error: ae } = await sb.from('options').insert({
    question_id: q2.id, value: addonValue, label: 'Com estore',
    order_index: (i + 1) * 2, is_final_answer: true,
    is_addon: true, addon_info: null, parent_option_id: opt.id,
    next_question_index: null,
  }).select('id').single();
  if (ae) throw new Error(`Estore ${s.label}: ${ae.message}`);

  await sb.from('costs').insert([
    { option_id: addon.id, cost_type: 'material', value: s.emat },
    { option_id: addon.id, cost_type: 'labor',    value: s.emo  },
  ]);
  await sb.from('question_rules').insert({ option_id: addon.id, rule_type: 'fixed', quantity_formula: '1' });
  await sb.from('budget_items').insert({
    option_id: addon.id, description: `Estore ${s.label}`, category: 'Janelas', order_index: (i + 1) * 2,
  });

  console.log(`  └ ${s.label} + estore`);
}

console.log('\n✅ Questionário de janelas criado.');
