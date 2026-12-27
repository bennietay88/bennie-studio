-- Minimal Postgres fixture for customer/support-agent conversation RLS.
DO $$ BEGIN
  CREATE ROLE anon NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE ROLE authenticated NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE ROLE service_role NOLOGIN BYPASSRLS;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS private;

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  role text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  staff_permissions text[] NOT NULL DEFAULT '{}'
);

CREATE OR REPLACE FUNCTION public.has_platform_permission(p_permission text)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.status = 'active'
      AND (
        p.role = 'super_admin'
        OR (p.role = 'platform_staff' AND p_permission = ANY(p.staff_permissions))
      )
  )
$$;

CREATE OR REPLACE FUNCTION private.is_super_admin()
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.role = 'super_admin'
      AND p.status = 'active'
  )
$$;

CREATE TABLE public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  subject text NOT NULL,
  status text DEFAULT 'open',
  priority text DEFAULT 'medium',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
CREATE TABLE public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  sender_id uuid,
  content text NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own tickets"
  ON public.support_tickets FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()));
CREATE POLICY "Support staff view tickets"
  ON public.support_tickets FOR SELECT TO authenticated
  USING (public.has_platform_permission('support') OR public.has_platform_permission('customer_health'));
CREATE POLICY "Super Admins can manage all tickets"
  ON public.support_tickets FOR ALL TO authenticated
  USING (private.is_super_admin());

CREATE POLICY "Super Admins can manage all messages"
  ON public.support_messages FOR ALL TO authenticated
  USING (private.is_super_admin());
CREATE POLICY "Users can manage messages for own tickets"
  ON public.support_messages FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.support_tickets t
    WHERE t.id = support_messages.ticket_id
      AND t.user_id = (SELECT auth.uid())
  ));

INSERT INTO public.profiles (id, role, status, staff_permissions) VALUES
 ('10000000-0000-4000-8000-000000000001','business_admin','active','{}'),
 ('10000000-0000-4000-8000-000000000002','business_admin','active','{}'),
 ('10000000-0000-4000-8000-000000000003','platform_staff','active',ARRAY['support']),
 ('10000000-0000-4000-8000-000000000004','platform_staff','active',ARRAY['sales']),
 ('10000000-0000-4000-8000-000000000005','super_admin','active','{}'),
 ('10000000-0000-4000-8000-000000000006','platform_staff','active',ARRAY['customer_health']);

INSERT INTO public.support_tickets (id,user_id,subject) VALUES
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Customer A ticket'),
 ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','Customer B ticket');
INSERT INTO public.support_messages (id,ticket_id,sender_id,content) VALUES
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Customer A message'),
 ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','Customer B message');

GRANT USAGE ON SCHEMA public, auth, private TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.has_platform_permission(text) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION private.is_super_admin() TO authenticated, anon, service_role;
GRANT SELECT ON public.profiles TO authenticated, anon, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.support_tickets, public.support_messages TO authenticated, service_role;
GRANT SELECT ON public.support_tickets, public.support_messages TO anon;
