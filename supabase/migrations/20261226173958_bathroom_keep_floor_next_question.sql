-- "Manter o pavimento atual" (3.2) saltava as paredes (3.3) e as louças (3.4).
DO $$
DECLARE n INT;
BEGIN
  UPDATE public.options o SET next_question_index = '3.3'
  FROM public.questions q
  WHERE q.id = o.question_id AND q.index = '3.2' AND o.value = 'keep' AND o.next_question_index = '3.5';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'opção: esperava 1, foram %', n; END IF;

  UPDATE public.draft_options o SET next_question_index = '3.3'
  FROM public.draft_questions q
  WHERE q.id = o.question_id AND q.index = '3.2' AND o.value = 'keep' AND o.next_question_index = '3.5';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'rascunho: esperava 1, foram %', n; END IF;
END $$;
