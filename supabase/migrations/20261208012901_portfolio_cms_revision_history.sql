begin;
create function public.portfolio_cms_archive_revision() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
 insert into public.portfolio_cms_revisions(kind,record_id,revision,data,updated_at,updated_by)
 values(old.kind,old.record_id,old.revision,old.data,old.updated_at,old.updated_by);
 new.revision := old.revision + 1;
 new.updated_at := now();
 return new;
end; $$;
revoke all on function public.portfolio_cms_archive_revision() from public, anon, authenticated;
grant execute on function public.portfolio_cms_archive_revision() to service_role;
create trigger portfolio_cms_revision_before_update before update on public.portfolio_cms_records for each row execute function public.portfolio_cms_archive_revision();
commit;