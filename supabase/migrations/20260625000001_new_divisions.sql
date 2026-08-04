-- ============================================
-- DIVISÕES NOVAS + UPDATE DE PREFIXES
-- ============================================

-- Assign questionnaire prefixes to existing divisions
UPDATE divisions SET prefix = '5' WHERE label = 'Pintura'    AND prefix IS NULL;
UPDATE divisions SET prefix = '6' WHERE label = 'Pavimentos' AND prefix IS NULL;
UPDATE divisions SET prefix = '7' WHERE label = 'Janelas'    AND prefix IS NULL;

-- Shift order_index to make room for Quarto (4) after Casa de banho (3)
UPDATE divisions SET order_index = 5  WHERE label = 'Pintura';
UPDATE divisions SET order_index = 6  WHERE label = 'Pavimentos';
UPDATE divisions SET order_index = 7  WHERE label = 'Janelas';
UPDATE divisions SET order_index = 9  WHERE label = 'Eletricidade';
UPDATE divisions SET order_index = 10 WHERE label = 'Canalização';
UPDATE divisions SET order_index = 11 WHERE label = 'Jardim';
UPDATE divisions SET order_index = 12 WHERE label = 'Outros';

-- Insert Quarto and Circulação
INSERT INTO divisions (prefix, label, subtitle, icon_type, bg_color, icon_color, is_active, order_index) VALUES
('4', 'Quarto',     'Pavimentos, roupeiro, revestimentos',       'quarto',   'rgb(237, 234, 244)', 'rgb(90, 74, 140)',  true, 4),
('8', 'Circulação', 'Entrada, corredor e hall de distribuição',  'corredor', 'rgb(242, 240, 235)', 'rgb(100, 88, 65)', true, 8);
