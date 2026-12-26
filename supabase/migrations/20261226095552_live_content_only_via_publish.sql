-- O conteúdo do site só muda ao publicar: o admin deixa de poder escrever diretamente nestas tabelas.
DROP POLICY "admin_all_divisions"    ON public.divisions;
DROP POLICY "admin_all_questions"    ON public.questions;
DROP POLICY "admin_all_options"      ON public.options;
DROP POLICY "admin_all_costs"        ON public.costs;
DROP POLICY "admin_all_rules"        ON public.question_rules;
DROP POLICY "admin_all_budget_items" ON public.budget_items;
