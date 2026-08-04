-- ============================================
-- JANELAS (prefix 7) — serviço transversal
-- ============================================
-- O custo total por vão = base (material caixilho) + upgrade vidro + proteção solar + remates
-- Cada pergunta contribui com o seu custo, usando formula = Q7.1 (nº de vãos).
--
-- Preços unitários (por vão):
--   PVC:        mat 250, labor 150
--   Alumínio:   mat 350, labor 180
--   Madeira:    mat 550, labor 200
--   Vidro duplo std: incluído (sem custo extra)
--   Vidro duplo HQ: mat +100/vão
--   Vidro triplo:   mat +200/vão
--   Estores elétricos:      mat 200, labor 80
--   Persianas exteriores:   mat 300, labor 100
--   Remates de obra:        mat  50, labor 200

-- PERGUNTAS
INSERT INTO questions (index, text, type, required, help_text, unit, order_index, parent_index, next_question_index) VALUES
('7.1', 'Quantos vãos (janelas + portas exteriores) vai substituir?', 'numeric', true, 'Inclua janelas e portas exteriores de vidro.', 'un', 1, NULL, '7.2'),
('7.2', 'Qual o material do caixilho?',                               'choice',  true, 'O material define o aspeto, isolamento e manutenção.',   NULL, 2, NULL, NULL),
('7.3', 'Que tipo de vidro pretende?',                                'choice',  true, 'Vidro duplo HQ melhora o isolamento térmico e acústico.', NULL, 3, NULL, NULL),
('7.4', 'Pretende incluir proteção solar?',                          'choice',  true, NULL,                                                        NULL, 4, NULL, NULL),
('7.5', 'Incluir obra de remates (rebocos e acabamentos)?',          'choice',  true, 'Cobre os trabalhos de argamassa e pintura à volta das novas caixilharias.', NULL, 5, NULL, NULL);

-- OPÇÕES

-- Q7.2 Material (todos → 7.3)
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'pvc',       'PVC',                    '7.3', false, 1 FROM questions WHERE index = '7.2' UNION ALL
SELECT id, 'aluminium', 'Alumínio termolacado',   '7.3', false, 2 FROM questions WHERE index = '7.2' UNION ALL
SELECT id, 'wood',      'Madeira',                '7.3', false, 3 FROM questions WHERE index = '7.2';

-- Q7.3 Vidro (todos → 7.4)
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'double_std', 'Vidro duplo standard (incluído na base)', '7.4', false, 1 FROM questions WHERE index = '7.3' UNION ALL
SELECT id, 'double_hq',  'Vidro duplo alto desempenho (+upgrade)',  '7.4', false, 2 FROM questions WHERE index = '7.3' UNION ALL
SELECT id, 'triple',     'Vidro triplo (+upgrade)',                 '7.4', false, 3 FROM questions WHERE index = '7.3';

-- Q7.4 Proteção solar (todos → 7.5)
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'none',              'Sem proteção solar',       '7.5', false, 1 FROM questions WHERE index = '7.4' UNION ALL
SELECT id, 'electric_blinds',   'Estores elétricos',        '7.5', false, 2 FROM questions WHERE index = '7.4' UNION ALL
SELECT id, 'exterior_shutters', 'Persianas exteriores',     '7.5', false, 3 FROM questions WHERE index = '7.4';

-- Q7.5 Remates (final)
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'no',  'Não — só fornecimento e montagem das janelas', NULL, true, 1 FROM questions WHERE index = '7.5' UNION ALL
SELECT id, 'yes', 'Sim — incluir obra de remates',               NULL, true, 2 FROM questions WHERE index = '7.5';

-- REGRAS DE QUANTIDADE (qty = nº de vãos para tudo)
INSERT INTO question_rules (option_id, rule_type, quantity_formula, description) VALUES
-- Material
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.2' AND o.value='pvc'),       'formula', 'Q7.1', 'Nº de vãos'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.2' AND o.value='aluminium'), 'formula', 'Q7.1', 'Nº de vãos'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.2' AND o.value='wood'),      'formula', 'Q7.1', 'Nº de vãos'),
-- Vidro upgrades
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.3' AND o.value='double_hq'), 'formula', 'Q7.1', 'Nº de vãos para upgrade vidro'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.3' AND o.value='triple'),    'formula', 'Q7.1', 'Nº de vãos para upgrade vidro'),
-- Proteção solar
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.4' AND o.value='electric_blinds'),   'formula', 'Q7.1', 'Nº de vãos'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.4' AND o.value='exterior_shutters'), 'formula', 'Q7.1', 'Nº de vãos'),
-- Remates
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.5' AND o.value='yes'), 'formula', 'Q7.1', 'Nº de vãos para remates');

-- CUSTOS
INSERT INTO costs (option_id, cost_type, value, description) VALUES
-- PVC
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.2' AND o.value='pvc'), 'material', 250.00, 'Caixilharia PVC (por vão)'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.2' AND o.value='pvc'), 'labor',    150.00, 'Montagem (por vão)'),
-- Alumínio
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.2' AND o.value='aluminium'), 'material', 350.00, 'Caixilharia alumínio termolacado (por vão)'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.2' AND o.value='aluminium'), 'labor',    180.00, 'Montagem (por vão)'),
-- Madeira
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.2' AND o.value='wood'), 'material', 550.00, 'Caixilharia madeira (por vão)'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.2' AND o.value='wood'), 'labor',    200.00, 'Montagem (por vão)'),
-- Vidro duplo HQ (upgrade)
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.3' AND o.value='double_hq'), 'material', 100.00, 'Upgrade para vidro duplo alto desempenho (por vão)'),
-- Vidro triplo (upgrade)
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.3' AND o.value='triple'), 'material', 200.00, 'Upgrade para vidro triplo (por vão)'),
-- Estores elétricos
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.4' AND o.value='electric_blinds'), 'material', 200.00, 'Estore elétrico (por vão)'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.4' AND o.value='electric_blinds'), 'labor',     80.00, 'Instalação (por vão)'),
-- Persianas
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.4' AND o.value='exterior_shutters'), 'material', 300.00, 'Persiana exterior (por vão)'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.4' AND o.value='exterior_shutters'), 'labor',    100.00, 'Instalação (por vão)'),
-- Remates
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.5' AND o.value='yes'), 'material',  50.00, 'Materiais de remate (por vão)'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.5' AND o.value='yes'), 'labor',    200.00, 'Obra de remates — argamassa e pintura (por vão)');

-- ITENS DE ORÇAMENTO
INSERT INTO budget_items (option_id, description, category, order_index) VALUES
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.2' AND o.value='pvc'),               'Caixilharia PVC (inclui montagem)',                    'Janelas',               1),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.2' AND o.value='aluminium'),         'Caixilharia Alumínio termolacado (inclui montagem)',   'Janelas',               2),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.2' AND o.value='wood'),              'Caixilharia Madeira (inclui montagem)',                'Janelas',               3),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.3' AND o.value='double_hq'),         'Vidro duplo alto desempenho — upgrade',               'Janelas',               4),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.3' AND o.value='triple'),            'Vidro triplo — upgrade',                              'Janelas',               5),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.4' AND o.value='electric_blinds'),   'Estores elétricos',                                   'Proteção Solar',        6),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.4' AND o.value='exterior_shutters'), 'Persianas exteriores',                                'Proteção Solar',        7),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='7.5' AND o.value='yes'),               'Obra de remates (rebocos e acabamentos)',              'Obra Complementar',     8);
