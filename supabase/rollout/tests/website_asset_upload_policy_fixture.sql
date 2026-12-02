-- Isolated PostgreSQL fixture for the production Storage policy migration.
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END;
$roles$;
ALTER ROLE service_role BYPASSRLS;

CREATE SCHEMA storage;
CREATE TABLE storage.objects (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  bucket_id text NOT NULL,
  name text NOT NULL
);
GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON SEQUENCE storage.objects_id_seq TO anon, authenticated, service_role;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- A broad legacy policy ensures the restrictive policy is tested against an
-- otherwise-permissive tenant bucket surface.
CREATE POLICY legacy_website_asset_access
  ON storage.objects FOR ALL TO anon, authenticated
  USING (bucket_id = 'website-assets')
  WITH CHECK (bucket_id = 'website-assets');

INSERT INTO storage.objects(bucket_id, name)
VALUES ('website-assets', 'sites/tenant-b/site-2/existing.png');
