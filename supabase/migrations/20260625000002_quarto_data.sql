-- ============================================
-- QUARTO (prefix 4)
-- ============================================
-- Custos por m²:
--   Demolição:          labor  12.00
--   Pavimento cerâmico: mat 24.48 (mosaico+argamassa+rejunte), labor 18.00
--   Pavimento vinílico: mat 18.00, labor 14.00
--   Pavimento flutuante:mat 22.00, labor 14.00
--   Pavimento madeira:  mat 45.00, labor 25.00
--   Pintura paredes:    mat  3.08 (primário+tinta), labor 8.00
--   Azulejo paredes:    mat 26.48 (azulejo+argamassa+rejunte), labor 18.00
--   Pintura teto:       mat  3.08, labor 8.00
--   Teto falso pladur:  mat 12.00, labor 13.00
-- Custos fixos:
--   Roupeiro linha:     mat 1200.00, labor 240.00
--   Roupeiro à medida:  mat 3000.00, labor 600.00
--   Elétrica acrescentar: mat 56.50, labor 280.00
--   Elétrica nova:      mat 152.00, labor 840.00

-- PERGUNTAS
INSERT INTO questions (index, text, type, required, help_text, unit, order_index, parent_index, next_question_index) VALUES
('4.1',   'Qual é a área total do quarto, em m²?',            'numeric', true, 'Use comprimento × largura. Ex: 3,5 m × 3 m = 10,5 m²',                  'm2', 1,  NULL,  '4.2'),
('4.2',   'Qual é o estado atual do quarto?',                 'choice',  true, 'Escolha a opção que melhor descreve a situação.',                          NULL, 2,  NULL,  NULL),
('4.3',   'Quantos m² precisam de demolição?',                'numeric', true, 'Se não tem a certeza, use a área total do quarto.',                        'm2', 3,  NULL,  '4.4'),
('4.4',   'O que pretende fazer no pavimento?',               'choice',  true, 'Pode sempre ajustar mais tarde no orçamento.',                             NULL, 4,  NULL,  NULL),
('4.4.1', 'Quantos m² de pavimento?',                         'numeric', true, 'Normalmente igual à área do quarto. Adicione 10% para desperdício.',       'm2', 5,  '4.4', '4.5'),
('4.5',   'O que pretende fazer nas paredes?',                'choice',  true, NULL,                                                                        NULL, 6,  NULL,  NULL),
('4.5.1', 'Quantos m² de parede?',                            'numeric', true, 'Some: largura × altura de cada parede. Subtraia janelas e portas.',         'm2', 7,  '4.5', '4.6'),
('4.6',   'O que pretende fazer no teto?',                    'choice',  true, NULL,                                                                        NULL, 8,  NULL,  NULL),
('4.6.1', 'Quantos m² de teto?',                              'numeric', true, 'Normalmente igual à área total do quarto.',                                'm2', 9,  '4.6', '4.7'),
('4.7',   'Pretende incluir roupeiro no orçamento?',          'choice',  true, 'O roupeiro representa tipicamente 15–25% do custo total de um quarto.',    NULL, 10, NULL,  NULL),
('4.8',   'O que vai ser feito na instalação elétrica?',      'choice',  true, NULL,                                                                        NULL, 11, NULL,  NULL);

-- OPÇÕES

-- Q4.2 Estado atual
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'full_demolition',    'Demolição completa — retirar tudo',           '4.3', false, 1 FROM questions WHERE index = '4.2' UNION ALL
SELECT id, 'partial_renovation', 'Renovação parcial — retirar alguns elementos', '4.3', false, 2 FROM questions WHERE index = '4.2' UNION ALL
SELECT id, 'just_finishing',     'Apenas acabamentos — sem demolição',            '4.4', false, 3 FROM questions WHERE index = '4.2';

-- Q4.4 Pavimento
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'keep',         'Manter o pavimento atual',         '4.5',   false, 1 FROM questions WHERE index = '4.4' UNION ALL
SELECT id, 'new_ceramic',  'Novo pavimento cerâmico',          '4.4.1', false, 2 FROM questions WHERE index = '4.4' UNION ALL
SELECT id, 'new_vinyl',    'Novo pavimento vinílico',          '4.4.1', false, 3 FROM questions WHERE index = '4.4' UNION ALL
SELECT id, 'new_floating', 'Novo pavimento flutuante/laminado','4.4.1', false, 4 FROM questions WHERE index = '4.4' UNION ALL
SELECT id, 'new_wood',     'Novo pavimento madeira/parquet',   '4.4.1', false, 5 FROM questions WHERE index = '4.4';

-- Q4.5 Paredes
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'keep',  'Manter as paredes',         '4.6',   false, 1 FROM questions WHERE index = '4.5' UNION ALL
SELECT id, 'paint', 'Pintar as paredes',         '4.5.1', false, 2 FROM questions WHERE index = '4.5' UNION ALL
SELECT id, 'tile',  'Revestir as paredes (azulejo)', '4.5.1', false, 3 FROM questions WHERE index = '4.5';

-- Q4.6 Teto
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'keep',          'Manter o teto',          '4.7',   false, 1 FROM questions WHERE index = '4.6' UNION ALL
SELECT id, 'paint',         'Pintar o teto',          '4.6.1', false, 2 FROM questions WHERE index = '4.6' UNION ALL
SELECT id, 'false_ceiling', 'Teto falso em pladur',   '4.6.1', false, 3 FROM questions WHERE index = '4.6';

-- Q4.7 Roupeiro
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'none',   'Sem roupeiro novo',                    '4.8', false, 1 FROM questions WHERE index = '4.7' UNION ALL
SELECT id, 'line',   'Roupeiro de linha (tipo IKEA/Leroy)',  '4.8', false, 2 FROM questions WHERE index = '4.7' UNION ALL
SELECT id, 'custom', 'Roupeiro à medida (marcenaria)',       '4.8', false, 3 FROM questions WHERE index = '4.7';

-- Q4.8 Elétrica
INSERT INTO options (question_id, value, label, next_question_index, is_final_answer, order_index)
SELECT id, 'keep',    'Manter a instalação elétrica',        NULL, true, 1 FROM questions WHERE index = '4.8' UNION ALL
SELECT id, 'add',     'Acrescentar tomadas e pontos de luz', NULL, true, 2 FROM questions WHERE index = '4.8' UNION ALL
SELECT id, 'rewire',  'Instalação elétrica nova de raiz',    NULL, true, 3 FROM questions WHERE index = '4.8';

-- REGRAS DE QUANTIDADE
INSERT INTO question_rules (option_id, rule_type, quantity_formula, description) VALUES
-- Demolição
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.2' AND o.value='full_demolition'),    'formula', 'Q4.3',   'Área de demolição'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.2' AND o.value='partial_renovation'), 'formula', 'Q4.3',   'Área de demolição parcial'),
-- Pavimento
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.4' AND o.value='new_ceramic'),        'formula', 'Q4.4.1', 'Área de pavimento cerâmico'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.4' AND o.value='new_vinyl'),          'formula', 'Q4.4.1', 'Área de pavimento vinílico'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.4' AND o.value='new_floating'),       'formula', 'Q4.4.1', 'Área de pavimento flutuante'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.4' AND o.value='new_wood'),           'formula', 'Q4.4.1', 'Área de pavimento madeira'),
-- Paredes
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.5' AND o.value='paint'),              'formula', 'Q4.5.1', 'Área de paredes a pintar'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.5' AND o.value='tile'),               'formula', 'Q4.5.1', 'Área de paredes a azulejar'),
-- Teto
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.6' AND o.value='paint'),              'formula', 'Q4.6.1', 'Área de teto a pintar'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.6' AND o.value='false_ceiling'),      'formula', 'Q4.6.1', 'Área de teto falso'),
-- Roupeiro
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.7' AND o.value='line'),               'fixed', '1', NULL),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.7' AND o.value='custom'),             'fixed', '1', NULL),
-- Elétrica
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.8' AND o.value='add'),                'fixed', '1', NULL),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.8' AND o.value='rewire'),             'fixed', '1', NULL);

-- CUSTOS
INSERT INTO costs (option_id, cost_type, value, description) VALUES
-- Demolição
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.2' AND o.value='full_demolition'),    'labor',    12.00, 'Demolição e remoção /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.2' AND o.value='partial_renovation'), 'labor',    12.00, 'Demolição e remoção /m²'),
-- Pavimento cerâmico
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.4' AND o.value='new_ceramic'), 'material', 24.48, 'Mosaico + argamassa + rejunte /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.4' AND o.value='new_ceramic'), 'labor',    18.00, 'Assentamento /m²'),
-- Pavimento vinílico
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.4' AND o.value='new_vinyl'), 'material', 18.00, 'Pavimento vinílico /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.4' AND o.value='new_vinyl'), 'labor',    14.00, 'Aplicação /m²'),
-- Pavimento flutuante
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.4' AND o.value='new_floating'), 'material', 22.00, 'Pavimento flutuante/laminado /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.4' AND o.value='new_floating'), 'labor',    14.00, 'Aplicação /m²'),
-- Pavimento madeira
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.4' AND o.value='new_wood'), 'material', 45.00, 'Parquet/madeira /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.4' AND o.value='new_wood'), 'labor',    25.00, 'Aplicação /m²'),
-- Pintura paredes
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.5' AND o.value='paint'), 'material', 3.08, 'Primário + tinta interior /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.5' AND o.value='paint'), 'labor',    8.00, 'Pintura de paredes /m²'),
-- Azulejo paredes
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.5' AND o.value='tile'), 'material', 26.48, 'Azulejo + argamassa + rejunte /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.5' AND o.value='tile'), 'labor',    18.00, 'Assentamento /m²'),
-- Pintura teto
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.6' AND o.value='paint'), 'material', 3.08, 'Primário + tinta /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.6' AND o.value='paint'), 'labor',    8.00, 'Pintura de teto /m²'),
-- Teto falso
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.6' AND o.value='false_ceiling'), 'material', 12.00, 'Pladur + estrutura metálica /m²'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.6' AND o.value='false_ceiling'), 'labor',    13.00, 'Instalação /m²'),
-- Roupeiro linha
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.7' AND o.value='line'), 'material', 1200.00, 'Roupeiro de linha (fornecimento)'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.7' AND o.value='line'), 'labor',     240.00, 'Montagem 8h'),
-- Roupeiro à medida
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.7' AND o.value='custom'), 'material', 3000.00, 'Roupeiro à medida (marcenaria)'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.7' AND o.value='custom'), 'labor',     600.00, 'Fabrico e montagem 20h'),
-- Elétrica acrescentar
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.8' AND o.value='add'), 'material',  56.50, 'Cabo + caixas + tomadas adicionais'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.8' AND o.value='add'), 'labor',    280.00, 'Eletricista 8h'),
-- Elétrica nova
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.8' AND o.value='rewire'), 'material', 152.00, 'Cabo + caixas + tomadas completos'),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.8' AND o.value='rewire'), 'labor',    840.00, 'Eletricista 24h');

-- ITENS DE ORÇAMENTO
INSERT INTO budget_items (option_id, description, category, order_index) VALUES
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.2' AND o.value='full_demolition'),    'Demolição e remoção de entulho',      'Demolição',           1),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.2' AND o.value='partial_renovation'), 'Demolição e remoção de entulho',      'Demolição',           2),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.4' AND o.value='new_ceramic'),        'Pavimento Cerâmico',                   'Pavimento',           3),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.4' AND o.value='new_vinyl'),          'Pavimento Vinílico',                   'Pavimento',           4),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.4' AND o.value='new_floating'),       'Pavimento Flutuante / Laminado',       'Pavimento',           5),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.4' AND o.value='new_wood'),           'Pavimento Madeira / Parquet',          'Pavimento',           6),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.5' AND o.value='paint'),              'Pintura de paredes',                   'Paredes',             7),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.5' AND o.value='tile'),               'Azulejo — paredes',                    'Paredes',             8),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.6' AND o.value='paint'),              'Pintura de teto',                      'Teto',                9),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.6' AND o.value='false_ceiling'),      'Teto falso em pladur',                 'Teto',                10),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.7' AND o.value='line'),               'Roupeiro de linha (tipo IKEA)',         'Carpintaria',         11),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.7' AND o.value='custom'),             'Roupeiro à medida',                    'Carpintaria',         12),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.8' AND o.value='add'),                'Tomadas e pontos de luz adicionais',   'Instalação Elétrica', 13),
((SELECT o.id FROM options o JOIN questions q ON o.question_id=q.id WHERE q.index='4.8' AND o.value='rewire'),             'Instalação elétrica nova',             'Instalação Elétrica', 14);
