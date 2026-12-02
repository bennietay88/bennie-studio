SET ROLE authenticated;
DO $test$
DECLARE affected integer;
BEGIN
  BEGIN
    INSERT INTO storage.objects(bucket_id, name) VALUES ('website-assets', 'sites/tenant-b/site-2/forged.png');
    RAISE EXCEPTION 'authenticated site-scoped direct insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'website-assets' AND name = 'sites/tenant-b/site-2/existing.png') THEN
    RAISE EXCEPTION 'authenticated client can enumerate site-scoped assets';
  END IF;
  UPDATE storage.objects SET name = 'sites/tenant-b/site-2/replaced.png'
    WHERE bucket_id = 'website-assets' AND name = 'sites/tenant-b/site-2/existing.png';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'authenticated client replaced a site-scoped asset'; END IF;
  DELETE FROM storage.objects WHERE bucket_id = 'website-assets' AND name = 'sites/tenant-b/site-2/existing.png';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'authenticated client deleted a site-scoped asset'; END IF;

  INSERT INTO storage.objects(bucket_id, name) VALUES ('website-assets', 'legacy/customer-upload.png');
  UPDATE storage.objects SET name = 'legacy/customer-upload-updated.png'
    WHERE bucket_id = 'website-assets' AND name = 'legacy/customer-upload.png';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN RAISE EXCEPTION 'legacy website-assets update was blocked'; END IF;
  DELETE FROM storage.objects WHERE bucket_id = 'website-assets' AND name = 'legacy/customer-upload-updated.png';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN RAISE EXCEPTION 'legacy website-assets delete was blocked'; END IF;
  INSERT INTO storage.objects(bucket_id, name) VALUES ('website-assets', 'legacy/customer-upload-retained.png');
END;
$test$;
RESET ROLE;

SET ROLE anon;
DO $test$
DECLARE affected integer;
BEGIN
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'website-assets' AND name = 'sites/tenant-b/site-2/existing.png') THEN
    RAISE EXCEPTION 'anonymous client can enumerate site-scoped assets';
  END IF;
  BEGIN
    INSERT INTO storage.objects(bucket_id, name) VALUES ('website-assets', 'sites/tenant-b/site-2/anonymous.png');
    RAISE EXCEPTION 'anonymous site-scoped direct insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  UPDATE storage.objects SET name = 'sites/tenant-b/site-2/anonymous-replaced.png'
    WHERE bucket_id = 'website-assets' AND name = 'sites/tenant-b/site-2/existing.png';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'anonymous client replaced a site-scoped asset'; END IF;
  DELETE FROM storage.objects WHERE bucket_id = 'website-assets' AND name = 'sites/tenant-b/site-2/existing.png';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'anonymous client deleted a site-scoped asset'; END IF;
END;
$test$;
RESET ROLE;

SET ROLE service_role;
INSERT INTO storage.objects(bucket_id, name) VALUES ('website-assets', 'sites/tenant-b/site-2/signed.png');
RESET ROLE;

DO $test$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'website-assets' AND name = 'legacy/customer-upload-retained.png') THEN
    RAISE EXCEPTION 'legacy customer website-assets path was blocked';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'website-assets' AND name = 'sites/tenant-b/site-2/signed.png') THEN
    RAISE EXCEPTION 'server-authorized signed upload was blocked';
  END IF;
  IF (SELECT count(*) FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND permissive = 'RESTRICTIVE') <> 4 THEN
    RAISE EXCEPTION 'expected four restrictive storage policies';
  END IF;
END;
$test$;
