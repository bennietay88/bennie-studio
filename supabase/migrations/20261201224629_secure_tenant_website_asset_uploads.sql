-- Site-scoped assets are managed by server-authorized signed upload URLs and
-- service-role backup/restore operations. Prevent direct client access to the
-- reserved `sites/` namespace even if an older broad Storage policy exists.
-- Public bucket URL downloads and server-created signed URLs remain supported.
-- Legacy website-assets paths remain available for backward compatibility.
drop policy if exists multi_site_signed_storage_only on storage.objects;
drop policy if exists multi_site_storage_read_only_via_server on storage.objects;
drop policy if exists multi_site_storage_update_only_via_server on storage.objects;
drop policy if exists multi_site_storage_delete_only_via_server on storage.objects;

create policy multi_site_signed_storage_only
  on storage.objects as restrictive
  for insert to anon, authenticated
  with check (bucket_id <> 'website-assets' or name not like 'sites/%');

create policy multi_site_storage_read_only_via_server
  on storage.objects as restrictive
  for select to anon, authenticated
  using (bucket_id <> 'website-assets' or name not like 'sites/%');

create policy multi_site_storage_update_only_via_server
  on storage.objects as restrictive
  for update to anon, authenticated
  using (bucket_id <> 'website-assets' or name not like 'sites/%')
  with check (bucket_id <> 'website-assets' or name not like 'sites/%');

create policy multi_site_storage_delete_only_via_server
  on storage.objects as restrictive
  for delete to anon, authenticated
  using (bucket_id <> 'website-assets' or name not like 'sites/%');

