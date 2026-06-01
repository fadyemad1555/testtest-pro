CREATE TABLE public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  category text,
  amount numeric NOT NULL DEFAULT 0,
  method text NOT NULL DEFAULT 'cash',
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exp read staff" ON public.expenses FOR SELECT TO authenticated USING (current_user_has_any_role());
CREATE POLICY "exp insert staff" ON public.expenses FOR INSERT TO authenticated WITH CHECK (current_user_has_any_role());
CREATE POLICY "exp update staff" ON public.expenses FOR UPDATE TO authenticated USING (current_user_has_any_role());
CREATE POLICY "exp delete admin" ON public.expenses FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));