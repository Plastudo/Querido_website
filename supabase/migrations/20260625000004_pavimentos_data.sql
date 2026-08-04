-- ============================================
-- PAVIMENTOS (prefix 6) — serviço transversal
-- ============================================
-- Custos /m²:
--   Cerâmico/Porcelânico: mat 24.48 (peça+argamassa+rejunte), labor 18.00
--   Vinílico:             mat 18.00, labor 14.00
--   Flutuante/Laminado:   mat 22.00, labor 14.00
--   Parquet/Madeira:      mat 45.00, labor 25.00
--   Microcimento:         mat 35.00, labor 30.00
-- Remoção de pavimento existente (/m²):
--   Cerâmico existente:   labor 8.00
--   Madeira existente:    labor 6.00
--   Vinílico existente:   labor 5.00
-- Regularização:
--   Betonilha autonivelante: mat 4.00, labor 6.00 /m²

-- PERGUNTAS
INSERT INTO questions (index, text, type, required, help_text, unit, order_index, parent_index, next_question_index) VALUES
('6.1', 'Que tipo de pavimento pretende?',            'choice',  true, 'Escolha o material. Pode ajustar o preço unitário no orçamento depois.',  NULL, 1, NULL, NULL),
('6.2', 'Qual a área total a pavimentar, em m²?',     'numeric', true, 'Adicione 10% para compensar desperdício de corte.',                        'm2', 2, NULL, '6.3'),
('6.3', 'Há pavimento existente a remover?',          'choice',  true, NULL,                                                                        NULL, 3, NULL, NULL),
('6.4', 'Há desnível a corrigir (betonilha)?',        'choice',  true, 'A betonilha autonivelante regulariza o pavimento base antes de assentar.', NULL, 4, NULL, NULL);

-- OPÇÕES

-- Q6.1 Tipo de pavimento (todos → 6.2)
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'ceramic',    'Cerâmico / Porcelânico', '6.2', false, 1 FROM questions WHERE index = '6.1' UNION ALL
SELECT id, 'vinyl',      'Vinílico',               '6.2', false, 2 FROM questions WHERE index = '6.1' UNION ALL
SELECT id, 'floating',   'Flutuante / Laminado',   '6.2', false, 3 FROM questions WHERE index = '6.1' UNION ALL
SELECT id, 'wood',       'Parquet / Madeira',       '6.2', false, 4 FROM questions WHERE index = '6.1' UNION ALL
SELECT id, 'microcement','Microcimento',            '6.2', false, 5 FROM questions WHERE index = '6.1';

-- Q6.3 Remoção de pavimento existente (todos → 6.4)
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'no',          'Não existe — espaço em bruto',     '6.4', false, 1 FROM questions WHERE index = '6.3' UNION ALL
SELECT id, 'yes_ceramic', 'Sim — cerâmico a remover',         '6.4', false, 2 FROM questions WHERE index = '6.3' UNION ALL
SELECT id, 'yes_wood',    'Sim — madeira a remover',          '6.4', false, 3 FROM questions WHERE index = '6.3' UNION ALL
SELECT id, 'yes_vinyl',   'Sim — vinílico a remover',         '6.4', false, 4 FROM questions WHERE index = '6.3';

-- Q6.4 Desnível / betonilha (final)
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'no',  'Não — pavimento base nivelado', NULL, true, 1 FROM questions WHERE index = '6.4' UNION ALL
SELECT id, 'yes', 'Sim — regularização necessária',NULL, true, 2 FROM questions WHERE index = '6.4';

-- REGRAS DE QUANTIDADE
INSERT INTO question_rules (option_id, rule_type, quantity_formula, description) VALUES
-- Tipo de pavimento: qty = área (Q6.2)
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='ceramic'),     'formula', 'Q6.2', 'Área total de pavimento'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='vinyl'),       'formula', 'Q6.2', 'Área total de pavimento'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='floating'),    'formula', 'Q6.2', 'Área total de pavimento'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='wood'),        'formula', 'Q6.2', 'Área total de pavimento'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='microcement'), 'formula', 'Q6.2', 'Área total de pavimento'),
-- Remoção
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.3' AND o.value='yes_ceramic'), 'formula', 'Q6.2', 'Área de remoção'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.3' AND o.value='yes_wood'),    'formula', 'Q6.2', 'Área de remoção'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.3' AND o.value='yes_vinyl'),   'formula', 'Q6.2', 'Área de remoção'),
-- Betonilha
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.4' AND o.value='yes'), 'formula', 'Q6.2', 'Área de betonilha');

-- CUSTOS
INSERT INTO costs (option_id, cost_type, value, description) VALUES
-- Cerâmico
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='ceramic'),     'material', 24.48, 'Mosaico/porcelânico + argamassa + rejunte /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='ceramic'),     'labor',    18.00, 'Assentamento /m²'),
-- Vinílico
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='vinyl'),       'material', 18.00, 'Pavimento vinílico /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='vinyl'),       'labor',    14.00, 'Aplicação /m²'),
-- Flutuante
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='floating'),    'material', 22.00, 'Pavimento flutuante/laminado /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='floating'),    'labor',    14.00, 'Aplicação /m²'),
-- Madeira
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='wood'),        'material', 45.00, 'Parquet/madeira /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='wood'),        'labor',    25.00, 'Aplicação /m²'),
-- Microcimento
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='microcement'), 'material', 35.00, 'Microcimento (primário + 2 demãos + verniz) /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='microcement'), 'labor',    30.00, 'Aplicação especializada /m²'),
-- Remoção cerâmico
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.3' AND o.value='yes_ceramic'), 'labor', 8.00, 'Remoção de mosaico e remoção de entulho /m²'),
-- Remoção madeira
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.3' AND o.value='yes_wood'),    'labor', 6.00, 'Remoção de pavimento de madeira /m²'),
-- Remoção vinílico
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.3' AND o.value='yes_vinyl'),   'labor', 5.00, 'Remoção de pavimento vinílico /m²'),
-- Betonilha
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.4' AND o.value='yes'), 'material', 4.00, 'Argamassa autonivelante /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.4' AND o.value='yes'), 'labor',    6.00, 'Aplicação de betonilha /m²');

-- ITENS DE ORÇAMENTO
INSERT INTO budget_items (option_id, description, category, order_index) VALUES
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='ceramic'),      'Pavimento Cerâmico / Porcelânico',          'Pavimento', 1),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='vinyl'),        'Pavimento Vinílico',                         'Pavimento', 2),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='floating'),     'Pavimento Flutuante / Laminado',             'Pavimento', 3),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='wood'),         'Pavimento Parquet / Madeira',                'Pavimento', 4),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.1' AND o.value='microcement'),  'Pavimento Microcimento',                     'Pavimento', 5),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.3' AND o.value='yes_ceramic'),  'Remoção de pavimento cerâmico',              'Demolição', 6),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.3' AND o.value='yes_wood'),     'Remoção de pavimento de madeira',            'Demolição', 7),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.3' AND o.value='yes_vinyl'),    'Remoção de pavimento vinílico',              'Demolição', 8),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='6.4' AND o.value='yes'),          'Betonilha autonivelante — regularização',    'Preparação', 9);
