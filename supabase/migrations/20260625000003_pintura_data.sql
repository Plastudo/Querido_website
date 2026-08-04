-- ============================================
-- PINTURA (prefix 5)
-- ============================================
-- Estrutura: cada "zona" (paredes/tetos/fachada) tem opção de gama,
-- seguida de pergunta numérica de área. Custos ligados à opção da gama,
-- com formula referenciando a área imediatamente a seguir.
--
-- Custos /m²:
--   Paredes standard:  mat 3.08 (primário+tinta), labor 8.00
--   Paredes premium:   mat 5.50 (tinta lavável alta cobertura), labor 10.00
--   Tetos standard:    mat 3.08, labor 8.00
--   Tetos premium:     mat 5.50, labor 10.00
--   Fachada:           mat 6.00 (tinta exteriores), labor 12.00
-- Custos fixos (preparação):
--   Prep fair:         labor 250.00  (reparações pontuais + primário)
--   Prep poor:         mat 300.00, labor 700.00  (estuque/reboco completo)

-- PERGUNTAS
INSERT INTO questions (index, text, type, required, help_text, unit, order_index, parent_index, next_question_index) VALUES
('5.1',   'O que pretende fazer nas paredes interiores?',  'choice',  true, 'A gama da tinta influencia a durabilidade e o aspeto final.',       NULL, 1,  NULL,  NULL),
('5.1.1', 'Quantos m² de paredes interiores?',             'numeric', true, 'Some: largura × altura de cada parede. Subtraia vãos de porta.',   'm2', 2,  '5.1', '5.2'),
('5.2',   'O que pretende fazer nos tetos?',               'choice',  true, NULL,                                                                NULL, 3,  NULL,  NULL),
('5.2.1', 'Quantos m² de teto?',                           'numeric', true, 'Normalmente igual à soma das áreas das divisões a pintar.',         'm2', 4,  '5.2', '5.3'),
('5.3',   'Vai pintar a fachada exterior?',                'choice',  true, 'Inclui todas as faces exteriores do edifício.',                    NULL, 5,  NULL,  NULL),
('5.3.1', 'Quantos m² de fachada exterior?',               'numeric', true, 'Inclua todas as faces, subtraindo vãos (janelas e portas).',        'm2', 6,  '5.3', '5.4'),
('5.4',   'Qual o estado das superfícies a pintar?',       'choice',  true, 'O estado determina a preparação necessária antes de pintar.',       NULL, 7,  NULL,  NULL);

-- OPÇÕES

-- Q5.1 Paredes interiores
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'nao',      'Não vou pintar paredes interiores',              '5.2',   false, 1 FROM questions WHERE index = '5.1' UNION ALL
SELECT id, 'standard', 'Sim — tinta standard (boa relação qualidade/preço)', '5.1.1', false, 2 FROM questions WHERE index = '5.1' UNION ALL
SELECT id, 'premium',  'Sim — tinta premium (lavável, alta durabilidade)',   '5.1.1', false, 3 FROM questions WHERE index = '5.1';

-- Q5.2 Tetos
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'nao',      'Não vou pintar tetos',                               '5.3',   false, 1 FROM questions WHERE index = '5.2' UNION ALL
SELECT id, 'standard', 'Sim — tinta standard',                               '5.2.1', false, 2 FROM questions WHERE index = '5.2' UNION ALL
SELECT id, 'premium',  'Sim — tinta premium',                                '5.2.1', false, 3 FROM questions WHERE index = '5.2';

-- Q5.3 Fachada exterior
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'nao',      'Não vou pintar a fachada',   '5.4',   false, 1 FROM questions WHERE index = '5.3' UNION ALL
SELECT id, 'standard', 'Sim — pintura de fachada',   '5.3.1', false, 2 FROM questions WHERE index = '5.3';

-- Q5.4 Estado das superfícies (final)
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'good', 'Bom estado — só lixar e aplicar primário',         NULL, true, 1 FROM questions WHERE index = '5.4' UNION ALL
SELECT id, 'fair', 'Reparações pontuais — fissuras e imperfeições',    NULL, true, 2 FROM questions WHERE index = '5.4' UNION ALL
SELECT id, 'poor', 'Mau estado — estuque ou reboco necessário',        NULL, true, 3 FROM questions WHERE index = '5.4';

-- REGRAS DE QUANTIDADE
INSERT INTO question_rules (option_id, rule_type, quantity_formula, description) VALUES
-- Paredes
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.1' AND o.value='standard'), 'formula', 'Q5.1.1', 'Área de paredes a pintar'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.1' AND o.value='premium'),  'formula', 'Q5.1.1', 'Área de paredes a pintar'),
-- Tetos
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.2' AND o.value='standard'), 'formula', 'Q5.2.1', 'Área de tetos a pintar'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.2' AND o.value='premium'),  'formula', 'Q5.2.1', 'Área de tetos a pintar'),
-- Fachada
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.3' AND o.value='standard'), 'formula', 'Q5.3.1', 'Área de fachada a pintar'),
-- Preparação: fórmula soma as áreas de todas as zonas respondidas
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.4' AND o.value='fair'), 'formula', 'Q5.1.1 + Q5.2.1 + Q5.3.1', 'Total m² a preparar'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.4' AND o.value='poor'), 'formula', 'Q5.1.1 + Q5.2.1 + Q5.3.1', 'Total m² a estucar');

-- CUSTOS
INSERT INTO costs (option_id, cost_type, value, description) VALUES
-- Paredes standard
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.1' AND o.value='standard'), 'material', 3.08, 'Primário + tinta látex /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.1' AND o.value='standard'), 'labor',    8.00, 'Pintura de paredes /m²'),
-- Paredes premium
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.1' AND o.value='premium'), 'material', 5.50, 'Primário + tinta lavável premium /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.1' AND o.value='premium'), 'labor',   10.00, 'Pintura de paredes /m²'),
-- Tetos standard
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.2' AND o.value='standard'), 'material', 3.08, 'Primário + tinta teto /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.2' AND o.value='standard'), 'labor',    8.00, 'Pintura de teto /m²'),
-- Tetos premium
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.2' AND o.value='premium'), 'material', 5.50, 'Primário + tinta teto premium /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.2' AND o.value='premium'), 'labor',   10.00, 'Pintura de teto /m²'),
-- Fachada
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.3' AND o.value='standard'), 'material', 6.00, 'Tinta exteriores + primário /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.3' AND o.value='standard'), 'labor',   12.00, 'Pintura de fachada /m²'),
-- Preparação fair (reparações pontuais)
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.4' AND o.value='fair'), 'material', 1.50, 'Massa de estucar + betume /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.4' AND o.value='fair'), 'labor',    5.00, 'Reparações pontuais /m²'),
-- Preparação poor (estuque/reboco completo)
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.4' AND o.value='poor'), 'material',  5.00, 'Argamassa de estuque /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.4' AND o.value='poor'), 'labor',    15.00, 'Estuque/reboco completo /m²');

-- ITENS DE ORÇAMENTO
INSERT INTO budget_items (option_id, description, category, order_index) VALUES
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.1' AND o.value='standard'), 'Pintura de paredes — standard',                  'Pintura Interior',  1),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.1' AND o.value='premium'),  'Pintura de paredes — premium',                   'Pintura Interior',  2),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.2' AND o.value='standard'), 'Pintura de tetos — standard',                    'Pintura Interior',  3),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.2' AND o.value='premium'),  'Pintura de tetos — premium',                     'Pintura Interior',  4),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.3' AND o.value='standard'), 'Pintura de fachada exterior',                    'Pintura Exterior',  5),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.4' AND o.value='fair'),     'Preparação de superfícies — reparações pontuais', 'Preparação',        6),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='5.4' AND o.value='poor'),     'Preparação de superfícies — estuque completo',   'Preparação',        7);
