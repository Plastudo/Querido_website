-- ============================================
-- CIRCULAÇÃO (prefix 8) — corredor, hall, entrada
-- ============================================
-- Custos /m²:
--   Demolição:          labor 12.00
--   Pavimento cerâmico: mat 24.48, labor 18.00
--   Pavimento vinílico: mat 18.00, labor 14.00
--   Pavimento flutuante:mat 22.00, labor 14.00
--   Pintura paredes:    mat  3.08, labor 8.00
--   Lambrim MDF:        mat 18.00, labor 12.00 /m² (altura ~1,2m)
--   Pintura teto:       mat  3.08, labor 8.00
--   Teto falso pladur:  mat 12.00, labor 13.00
-- Custos fixos:
--   Elétrica acrescentar: mat 45.00, labor 140.00 (4h×35)

-- PERGUNTAS
INSERT INTO questions (index, text, type, required, help_text, unit, order_index, parent_index, next_question_index) VALUES
('8.1',   'Qual é a área total da circulação, em m²?',        'numeric', true, 'Use comprimento × largura. Ex: corredor 6 m × 1,2 m = 7,2 m²',     'm2', 1,  NULL,  '8.2'),
('8.2',   'Qual é o estado atual do espaço?',                 'choice',  true, 'Escolha a opção que melhor descreve a situação.',                    NULL, 2,  NULL,  NULL),
('8.3',   'Quantos m² precisam de demolição?',                'numeric', true, 'Se não tem a certeza, use a área total da circulação.',              'm2', 3,  NULL,  '8.4'),
('8.4',   'O que pretende fazer no pavimento?',               'choice',  true, 'O pavimento da circulação deve ser durável e fácil de limpar.',      NULL, 4,  NULL,  NULL),
('8.4.1', 'Quantos m² de pavimento?',                         'numeric', true, 'Normalmente igual à área total da circulação. Adicione 10%.',        'm2', 5,  '8.4', '8.5'),
('8.5',   'O que pretende fazer nas paredes?',                'choice',  true, 'O lambrim protege as paredes do desgaste em zonas de passagem.',     NULL, 6,  NULL,  NULL),
('8.5.1', 'Quantos m² de parede?',                            'numeric', true, 'Some: largura × altura de cada parede da circulação.',               'm2', 7,  '8.5', '8.6'),
('8.6',   'O que pretende fazer no teto?',                    'choice',  true, NULL,                                                                  NULL, 8,  NULL,  NULL),
('8.6.1', 'Quantos m² de teto?',                              'numeric', true, 'Normalmente igual à área total da circulação.',                      'm2', 9,  '8.6', '8.7'),
('8.7',   'O que vai ser feito na instalação elétrica?',      'choice',  true, NULL,                                                                  NULL, 10, NULL,  NULL);

-- OPÇÕES

-- Q8.2 Estado atual
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'full_demolition',    'Demolição completa — retirar tudo',           '8.3', false, 1 FROM questions WHERE index = '8.2' UNION ALL
SELECT id, 'partial_renovation', 'Renovação parcial — retirar alguns elementos', '8.3', false, 2 FROM questions WHERE index = '8.2' UNION ALL
SELECT id, 'just_finishing',     'Apenas acabamentos — sem demolição',            '8.4', false, 3 FROM questions WHERE index = '8.2';

-- Q8.4 Pavimento
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'keep',         'Manter o pavimento atual',          '8.5',   false, 1 FROM questions WHERE index = '8.4' UNION ALL
SELECT id, 'new_ceramic',  'Novo pavimento cerâmico',           '8.4.1', false, 2 FROM questions WHERE index = '8.4' UNION ALL
SELECT id, 'new_vinyl',    'Novo pavimento vinílico',           '8.4.1', false, 3 FROM questions WHERE index = '8.4' UNION ALL
SELECT id, 'new_floating', 'Novo pavimento flutuante/laminado', '8.4.1', false, 4 FROM questions WHERE index = '8.4';

-- Q8.5 Paredes
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'keep',     'Manter as paredes',                              '8.6',   false, 1 FROM questions WHERE index = '8.5' UNION ALL
SELECT id, 'paint',    'Pintar as paredes',                              '8.5.1', false, 2 FROM questions WHERE index = '8.5' UNION ALL
SELECT id, 'wainscot', 'Lambrim (MDF ou madeira) até meia altura',       '8.5.1', false, 3 FROM questions WHERE index = '8.5';

-- Q8.6 Teto
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'keep',          'Manter o teto',        '8.7',   false, 1 FROM questions WHERE index = '8.6' UNION ALL
SELECT id, 'paint',         'Pintar o teto',        '8.6.1', false, 2 FROM questions WHERE index = '8.6' UNION ALL
SELECT id, 'false_ceiling', 'Teto falso em pladur', '8.6.1', false, 3 FROM questions WHERE index = '8.6';

-- Q8.7 Elétrica (final)
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'keep', 'Manter a instalação elétrica',        NULL, true, 1 FROM questions WHERE index = '8.7' UNION ALL
SELECT id, 'add',  'Acrescentar pontos de luz e tomadas', NULL, true, 2 FROM questions WHERE index = '8.7';

-- REGRAS DE QUANTIDADE
INSERT INTO question_rules (option_id, rule_type, quantity_formula, description) VALUES
-- Demolição
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.2' AND o.value='full_demolition'),    'formula', 'Q8.3',   'Área de demolição'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.2' AND o.value='partial_renovation'), 'formula', 'Q8.3',   'Área de demolição parcial'),
-- Pavimento
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.4' AND o.value='new_ceramic'),        'formula', 'Q8.4.1', 'Área de pavimento cerâmico'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.4' AND o.value='new_vinyl'),          'formula', 'Q8.4.1', 'Área de pavimento vinílico'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.4' AND o.value='new_floating'),       'formula', 'Q8.4.1', 'Área de pavimento flutuante'),
-- Paredes
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.5' AND o.value='paint'),              'formula', 'Q8.5.1', 'Área de paredes a pintar'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.5' AND o.value='wainscot'),           'formula', 'Q8.5.1', 'Área de lambrim'),
-- Teto
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.6' AND o.value='paint'),              'formula', 'Q8.6.1', 'Área de teto a pintar'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.6' AND o.value='false_ceiling'),      'formula', 'Q8.6.1', 'Área de teto falso'),
-- Elétrica
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.7' AND o.value='add'), 'fixed', '1', NULL);

-- CUSTOS
INSERT INTO costs (option_id, cost_type, value, description) VALUES
-- Demolição
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.2' AND o.value='full_demolition'),    'labor',    12.00, 'Demolição e remoção /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.2' AND o.value='partial_renovation'), 'labor',    12.00, 'Demolição e remoção /m²'),
-- Pavimento cerâmico
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.4' AND o.value='new_ceramic'), 'material', 24.48, 'Mosaico + argamassa + rejunte /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.4' AND o.value='new_ceramic'), 'labor',    18.00, 'Assentamento /m²'),
-- Pavimento vinílico
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.4' AND o.value='new_vinyl'), 'material', 18.00, 'Pavimento vinílico /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.4' AND o.value='new_vinyl'), 'labor',    14.00, 'Aplicação /m²'),
-- Pavimento flutuante
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.4' AND o.value='new_floating'), 'material', 22.00, 'Pavimento flutuante/laminado /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.4' AND o.value='new_floating'), 'labor',    14.00, 'Aplicação /m²'),
-- Pintura paredes
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.5' AND o.value='paint'), 'material', 3.08, 'Primário + tinta interior /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.5' AND o.value='paint'), 'labor',    8.00, 'Pintura de paredes /m²'),
-- Lambrim
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.5' AND o.value='wainscot'), 'material', 18.00, 'Lambrim MDF/madeira (material + perfis) /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.5' AND o.value='wainscot'), 'labor',    12.00, 'Aplicação de lambrim /m²'),
-- Pintura teto
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.6' AND o.value='paint'), 'material', 3.08, 'Primário + tinta /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.6' AND o.value='paint'), 'labor',    8.00, 'Pintura de teto /m²'),
-- Teto falso
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.6' AND o.value='false_ceiling'), 'material', 12.00, 'Pladur + estrutura metálica /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.6' AND o.value='false_ceiling'), 'labor',    13.00, 'Instalação /m²'),
-- Elétrica acrescentar
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.7' AND o.value='add'), 'material',  45.00, 'Cabo + caixas + pontos de luz adicionais'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.7' AND o.value='add'), 'labor',    140.00, 'Eletricista 4h');

-- ITENS DE ORÇAMENTO
INSERT INTO budget_items (option_id, description, category, order_index) VALUES
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.2' AND o.value='full_demolition'),    'Demolição e remoção de entulho',     'Demolição',           1),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.2' AND o.value='partial_renovation'), 'Demolição e remoção de entulho',     'Demolição',           2),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.4' AND o.value='new_ceramic'),        'Pavimento Cerâmico',                  'Pavimento',           3),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.4' AND o.value='new_vinyl'),          'Pavimento Vinílico',                  'Pavimento',           4),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.4' AND o.value='new_floating'),       'Pavimento Flutuante / Laminado',      'Pavimento',           5),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.5' AND o.value='paint'),              'Pintura de paredes',                  'Paredes',             6),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.5' AND o.value='wainscot'),           'Lambrim (MDF ou madeira)',            'Paredes',             7),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.6' AND o.value='paint'),              'Pintura de teto',                     'Teto',                8),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.6' AND o.value='false_ceiling'),      'Teto falso em pladur',                'Teto',                9),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='8.7' AND o.value='add'),                'Tomadas e pontos de luz adicionais',  'Instalação Elétrica', 10);
