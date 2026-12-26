-- Uniformizar as perguntas para a terceira pessoa, no site e nos rascunhos.
DO $$
DECLARE r RECORD; n INT;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('1.1',   'text',      'Queres aplicar pavimento?', 'Quer aplicar pavimento?'),
    ('1.1.1', 'help_text', 'Introduz a área em metros quadrados', 'Introduza a área em metros quadrados'),
    ('1.1.2', 'help_text', 'Seleciona o material preferido', 'Selecione o material preferido'),
    ('1.3',   'text',      'Queres aplicar revestimentos / pintar paredes?', 'Quer aplicar revestimentos / pintar paredes?'),
    ('1.3.2', 'help_text', 'Seleciona o material', 'Selecione o material'),
    ('1.4',   'text',      'Vais mudar a Instalação elétrica + TV?', 'Vai mudar a instalação elétrica + TV?'),
    ('1.5',   'text',      'Vais colocar porta na entrada da divisão?', 'Vai colocar porta na entrada da divisão?'),
    ('1.6',   'text',      'Vais intervir no teto?', 'Vai intervir no teto?'),
    ('1.6.1', 'text',      'Vais colocar teto falso?', 'Vai colocar teto falso?'),
    ('1.6.2', 'text',      'Queres colocar sancas? Se sim, em quantas paredes?', 'Quer colocar sancas? Se sim, em quantas paredes?'),
    ('1.6.2', 'help_text', 'Escolhe a opção desejada', 'Escolha a opção desejada'),
    ('1.6.3', 'text',      'Que tipo de iluminação queres?', 'Que tipo de iluminação quer?'),
    ('1.6.3', 'help_text', 'Seleciona o tipo de iluminação', 'Selecione o tipo de iluminação'),
    ('1.7',   'text',      'Queres considerar algum móvel de carpintaria?', 'Quer considerar algum móvel de carpintaria?'),
    ('1.7.1', 'text',      'Que tipo de móvel queres considerar?', 'Que tipo de móvel quer considerar?'),
    ('1.7.1', 'help_text', 'Escolhe o tipo de móvel', 'Escolha o tipo de móvel'),
    ('2.10',  'help_text', 'Seleciona todos os que queres. Podes ajustar os preços unitários depois no orçamento.', 'Selecione todos os que quer. Pode ajustar os preços unitários depois no orçamento.'),
    ('3.9',   'text',      'Como pretendes fazer a ventilação da casa de banho?', 'Como pretende fazer a ventilação da casa de banho?')
  ) AS t(idx, col, antes, depois)
  LOOP
    EXECUTE format('UPDATE public.questions SET %I = $1 WHERE index = $2 AND %I = $3', r.col, r.col) USING r.depois, r.idx, r.antes;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 1 THEN RAISE EXCEPTION 'pergunta % (%): esperava 1, foram %', r.idx, r.col, n; END IF;
    EXECUTE format('UPDATE public.draft_questions SET %I = $1 WHERE index = $2 AND %I = $3', r.col, r.col) USING r.depois, r.idx, r.antes;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 1 THEN RAISE EXCEPTION 'rascunho % (%): esperava 1, foram %', r.idx, r.col, n; END IF;
  END LOOP;
END $$;
