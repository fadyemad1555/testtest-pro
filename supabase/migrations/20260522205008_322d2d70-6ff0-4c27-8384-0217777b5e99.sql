
-- Roles enum + table
CREATE TYPE public.app_role AS ENUM ('admin', 'doctor', 'reception');

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role app_role NOT NULL,
  UNIQUE (user_id, role)
);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.current_user_has_any_role()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid())
$$;

-- Auto-create profile + default role (reception) on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email));
  -- default role; admin can promote later
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'reception');
  RETURN NEW;
END; $$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Patients
CREATE TABLE public.patients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT,
  age INT,
  gender TEXT,
  address TEXT,
  medical_history TEXT,
  allergies TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Services
CREATE TABLE public.services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  price NUMERIC(10,2) NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Appointments
CREATE TABLE public.appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  appointment_date DATE NOT NULL,
  appointment_time TIME NOT NULL,
  type TEXT,
  doctor_name TEXT,
  status TEXT NOT NULL DEFAULT 'confirmed', -- confirmed | completed | cancelled | postponed
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Invoices
CREATE TABLE public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  total NUMERIC(10,2) NOT NULL DEFAULT 0,
  discount NUMERIC(10,2) NOT NULL DEFAULT 0,
  paid NUMERIC(10,2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'cash', -- cash | vodafone_cash | bank_transfer
  status TEXT NOT NULL DEFAULT 'unpaid', -- unpaid | partial | paid
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
  service_name TEXT NOT NULL,
  price NUMERIC(10,2) NOT NULL DEFAULT 0,
  quantity INT NOT NULL DEFAULT 1
);

-- Enable RLS everywhere
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "profiles self read" ON public.profiles FOR SELECT TO authenticated
USING (auth.uid() = id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "profiles self update" ON public.profiles FOR UPDATE TO authenticated
USING (auth.uid() = id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "profiles admin insert" ON public.profiles FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin') OR auth.uid() = id);

-- user_roles policies
CREATE POLICY "roles self read" ON public.user_roles FOR SELECT TO authenticated
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "roles admin manage" ON public.user_roles FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Helper: any authenticated staff member (has at least one role)
-- Patients
CREATE POLICY "patients read staff" ON public.patients FOR SELECT TO authenticated
USING (public.current_user_has_any_role());
CREATE POLICY "patients insert staff" ON public.patients FOR INSERT TO authenticated
WITH CHECK (public.current_user_has_any_role());
CREATE POLICY "patients update staff" ON public.patients FOR UPDATE TO authenticated
USING (public.current_user_has_any_role());
CREATE POLICY "patients delete admin" ON public.patients FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Services
CREATE POLICY "services read staff" ON public.services FOR SELECT TO authenticated
USING (public.current_user_has_any_role());
CREATE POLICY "services insert staff" ON public.services FOR INSERT TO authenticated
WITH CHECK (public.current_user_has_any_role());
CREATE POLICY "services update staff" ON public.services FOR UPDATE TO authenticated
USING (public.current_user_has_any_role());
CREATE POLICY "services delete admin" ON public.services FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Appointments
CREATE POLICY "appt read staff" ON public.appointments FOR SELECT TO authenticated
USING (public.current_user_has_any_role());
CREATE POLICY "appt insert staff" ON public.appointments FOR INSERT TO authenticated
WITH CHECK (public.current_user_has_any_role());
CREATE POLICY "appt update staff" ON public.appointments FOR UPDATE TO authenticated
USING (public.current_user_has_any_role());
CREATE POLICY "appt delete admin" ON public.appointments FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Invoices
CREATE POLICY "inv read staff" ON public.invoices FOR SELECT TO authenticated
USING (public.current_user_has_any_role());
CREATE POLICY "inv insert staff" ON public.invoices FOR INSERT TO authenticated
WITH CHECK (public.current_user_has_any_role());
CREATE POLICY "inv update staff" ON public.invoices FOR UPDATE TO authenticated
USING (public.current_user_has_any_role());
CREATE POLICY "inv delete admin" ON public.invoices FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Invoice items
CREATE POLICY "invi read staff" ON public.invoice_items FOR SELECT TO authenticated
USING (public.current_user_has_any_role());
CREATE POLICY "invi insert staff" ON public.invoice_items FOR INSERT TO authenticated
WITH CHECK (public.current_user_has_any_role());
CREATE POLICY "invi update staff" ON public.invoice_items FOR UPDATE TO authenticated
USING (public.current_user_has_any_role());
CREATE POLICY "invi delete admin" ON public.invoice_items FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Seed default services
INSERT INTO public.services (name, price) VALUES
  ('كشف', 200),
  ('حشو', 500),
  ('تنظيف', 400),
  ('تقويم', 8000),
  ('زراعة', 12000),
  ('خلع', 300),
  ('تبييض', 1500);
