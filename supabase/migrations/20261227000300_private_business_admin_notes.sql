-- Move internal business notes out of the tenant-readable businesses table.
-- Preserve existing values and expose access only through service-role RPCs.

CREATE SCHEMA IF NOT EXISTS app_rpc_impl AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA app_rpc_impl FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA app_rpc_impl TO service_role;

CREATE TABLE IF NOT EXISTS app_rpc_impl.business_admin_notes (
  business_id uuid PRIMARY KEY REFERENCES public.businesses(id) ON DELETE CASCADE,
  note text NOT NULL DEFAULT '',
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT business_admin_notes_note_length CHECK (char_length(note) <= 10000)
);

ALTER TABLE app_rpc_impl.business_admin_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE app_rpc_impl.business_admin_notes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE app_rpc_impl.business_admin_notes TO service_role;

-- Copy existing notes before removing the tenant-readable column.
INSERT INTO app_rpc_impl.business_admin_notes (business_id, note, updated_at)
SELECT id, COALESCE(admin_notes, ''), now()
FROM public.businesses
WHERE NULLIF(BTRIM(COALESCE(admin_notes, '')), '') IS NOT NULL
ON CONFLICT (business_id) DO UPDATE
SET note = EXCLUDED.note,
    updated_at = EXCLUDED.updated_at;

CREATE OR REPLACE FUNCTION app_rpc_impl.admin_business_notes_list()
RETURNS TABLE (business_id uuid, note text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Service role required' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT notes.business_id, notes.note
    FROM app_rpc_impl.business_admin_notes AS notes
    ORDER BY notes.updated_at DESC;
END;
$function$;

CREATE OR REPLACE FUNCTION app_rpc_impl.admin_business_notes_upsert(
  p_business_id uuid,
  p_note text,
  p_actor_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Service role required' USING ERRCODE = '42501';
  END IF;
  IF p_business_id IS NULL OR p_note IS NULL OR char_length(p_note) > 10000 THEN
    RAISE EXCEPTION 'Invalid internal note input' USING ERRCODE = '22023';
  END IF;
  INSERT INTO app_rpc_impl.business_admin_notes (business_id, note, updated_by, updated_at)
  VALUES (p_business_id, p_note, p_actor_user_id, now())
  ON CONFLICT (business_id) DO UPDATE
    SET note = EXCLUDED.note,
        updated_by = EXCLUDED.updated_by,
        updated_at = EXCLUDED.updated_at;
END;
$function$;

REVOKE ALL ON FUNCTION app_rpc_impl.admin_business_notes_list() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app_rpc_impl.admin_business_notes_upsert(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app_rpc_impl.admin_business_notes_list() TO service_role;
GRANT EXECUTE ON FUNCTION app_rpc_impl.admin_business_notes_upsert(uuid, text, uuid) TO service_role;

-- PostgREST-facing wrappers are invoker functions and callable only with the
-- service-role JWT. The browser never receives a service-role credential.
CREATE OR REPLACE FUNCTION public.admin_business_notes_list()
RETURNS TABLE (business_id uuid, note text)
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $wrapper$
  SELECT * FROM app_rpc_impl.admin_business_notes_list();
$wrapper$;

CREATE OR REPLACE FUNCTION public.admin_business_notes_upsert(
  p_business_id uuid,
  p_note text,
  p_actor_user_id uuid
)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $wrapper$
  SELECT app_rpc_impl.admin_business_notes_upsert($1, $2, $3);
$wrapper$;

REVOKE ALL ON FUNCTION public.admin_business_notes_list() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_business_notes_upsert(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_business_notes_list() TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_business_notes_upsert(uuid, text, uuid) TO service_role;

-- Fail rather than cascade if an unknown dependent object still references
-- this column; any such dependency must be migrated explicitly.
ALTER TABLE public.businesses DROP COLUMN admin_notes;
