-- Restore support-agent access to ticket conversations while preserving
-- customer ownership, message authorship, and append-only conversation history.

drop policy if exists "Users can manage own tickets" on public.support_tickets;
drop policy if exists "Super Admins can manage all tickets" on public.support_tickets;
create policy "Users can view own support tickets"
  on public.support_tickets for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Users can create own support tickets"
  on public.support_tickets for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Users can update own support tickets"
  on public.support_tickets for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Support staff can update tickets"
  on public.support_tickets for update to authenticated
  using (public.has_platform_permission('support'))
  with check (public.has_platform_permission('support'));

drop policy if exists "Users can manage messages for own tickets" on public.support_messages;
drop policy if exists "Super Admins can manage all messages" on public.support_messages;
create policy "Users can view messages for own tickets"
  on public.support_messages for select to authenticated
  using (
    exists (
      select 1 from public.support_tickets t
      where t.id = support_messages.ticket_id
        and t.user_id = (select auth.uid())
    )
  );
create policy "Users can send messages on own tickets"
  on public.support_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.support_tickets t
      where t.id = support_messages.ticket_id
        and t.user_id = (select auth.uid())
    )
  );

create policy "Support staff can view ticket messages"
  on public.support_messages for select to authenticated
  using (
    (public.has_platform_permission('support') OR public.has_platform_permission('customer_health'))
    and exists (
      select 1 from public.support_tickets t
      where t.id = support_messages.ticket_id
    )
  );
create policy "Support staff can reply to tickets"
  on public.support_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.has_platform_permission('support')
    and exists (
      select 1 from public.support_tickets t
      where t.id = support_messages.ticket_id
    )
  );
