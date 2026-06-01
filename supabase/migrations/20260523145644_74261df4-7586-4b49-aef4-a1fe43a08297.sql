
-- Fix function permissions
GRANT EXECUTE ON FUNCTION public.current_user_has_any_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO authenticated;

-- Attach trigger so new signups auto-get profile + reception role
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill any existing users missing role/profile
INSERT INTO public.profiles (id, full_name)
SELECT u.id, COALESCE(u.raw_user_meta_data->>'full_name', u.email)
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
WHERE p.id IS NULL;

INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'reception'::app_role
FROM auth.users u
LEFT JOIN public.user_roles r ON r.user_id = u.id
WHERE r.user_id IS NULL;

-- Patient image
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS image_url text;

-- Prescriptions table
CREATE TABLE IF NOT EXISTS public.prescriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL,
  appointment_id uuid,
  medication text NOT NULL,
  dosage text,
  duration text,
  notes text,
  prescribed_at date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.prescriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "rx read staff" ON public.prescriptions FOR SELECT TO authenticated USING (public.current_user_has_any_role());
CREATE POLICY "rx insert staff" ON public.prescriptions FOR INSERT TO authenticated WITH CHECK (public.current_user_has_any_role());
CREATE POLICY "rx update staff" ON public.prescriptions FOR UPDATE TO authenticated USING (public.current_user_has_any_role());
CREATE POLICY "rx delete admin" ON public.prescriptions FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Lab tests table
CREATE TABLE IF NOT EXISTS public.lab_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL,
  test_name text NOT NULL,
  test_date date NOT NULL DEFAULT CURRENT_DATE,
  result text,
  status text NOT NULL DEFAULT 'pending',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lab_tests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "lab read staff" ON public.lab_tests FOR SELECT TO authenticated USING (public.current_user_has_any_role());
CREATE POLICY "lab insert staff" ON public.lab_tests FOR INSERT TO authenticated WITH CHECK (public.current_user_has_any_role());
CREATE POLICY "lab update staff" ON public.lab_tests FOR UPDATE TO authenticated USING (public.current_user_has_any_role());
CREATE POLICY "lab delete admin" ON public.lab_tests FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Payments table (multiple payments per invoice)
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  method text NOT NULL DEFAULT 'cash',
  paid_at timestamptz NOT NULL DEFAULT now(),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pay read staff" ON public.payments FOR SELECT TO authenticated USING (public.current_user_has_any_role());
CREATE POLICY "pay insert staff" ON public.payments FOR INSERT TO authenticated WITH CHECK (public.current_user_has_any_role());
CREATE POLICY "pay update staff" ON public.payments FOR UPDATE TO authenticated USING (public.current_user_has_any_role());
CREATE POLICY "pay delete admin" ON public.payments FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
