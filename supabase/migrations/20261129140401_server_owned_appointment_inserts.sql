-- Appointment creation now passes through rate-limited server routes that
-- validate a published website or the authenticated customer's tenant role.
-- Preserve service_role access for those routes and remove direct browser
-- inserts that previously allowed arbitrary public appointment rows.
REVOKE INSERT, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.appointments FROM anon, authenticated;
DROP POLICY IF EXISTS "Public can insert appointments" ON public.appointments;
