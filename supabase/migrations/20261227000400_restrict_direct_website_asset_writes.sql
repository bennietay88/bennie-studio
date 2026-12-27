-- Disallow direct browser writes to the public website-assets bucket.
-- Current application uploads use server-issued signed upload tokens; signed
-- token uploads continue to work, while raw authenticated/anonymous Storage
-- INSERT/UPDATE/DELETE requests are denied. Public reads remain unchanged.

DROP POLICY IF EXISTS website_assets_no_direct_client_insert ON storage.objects;
CREATE POLICY website_assets_no_direct_client_insert
  ON storage.objects
  AS RESTRICTIVE
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id <> 'website-assets');

DROP POLICY IF EXISTS website_assets_no_direct_client_update ON storage.objects;
CREATE POLICY website_assets_no_direct_client_update
  ON storage.objects
  AS RESTRICTIVE
  FOR UPDATE
  TO anon, authenticated
  USING (bucket_id <> 'website-assets')
  WITH CHECK (bucket_id <> 'website-assets');

DROP POLICY IF EXISTS website_assets_no_direct_client_delete ON storage.objects;
CREATE POLICY website_assets_no_direct_client_delete
  ON storage.objects
  AS RESTRICTIVE
  FOR DELETE
  TO anon, authenticated
  USING (bucket_id <> 'website-assets');
