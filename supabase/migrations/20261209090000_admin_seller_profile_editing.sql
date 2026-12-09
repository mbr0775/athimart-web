-- Admins can maintain an approved seller's profile and upload its avatar under
-- the seller's existing folder. Existing self-service policies stay in place.
begin;

create or replace function public.can_admin_edit_seller_profile(target_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles r
    where r.user_id = (select auth.uid()) and r.role::text = 'admin'
  ) and exists (
    select 1 from public.profiles p
    where p.id::text = target_id and p.role::text in ('seller', 'vendor')
      and p.seller_approval_status::text = 'approved'
  );
$$;
revoke all on function public.can_admin_edit_seller_profile(text) from public, anon, authenticated;
grant execute on function public.can_admin_edit_seller_profile(text) to authenticated;

drop policy if exists athimart_admin_read_seller_profiles on public.profiles;
create policy athimart_admin_read_seller_profiles on public.profiles for select to authenticated
  using ((select public.can_admin_edit_seller_profile(id::text)));
drop policy if exists athimart_admin_update_seller_profiles on public.profiles;
create policy athimart_admin_update_seller_profiles on public.profiles for update to authenticated
  using ((select public.can_admin_edit_seller_profile(id::text)))
  with check ((select public.can_admin_edit_seller_profile(id::text)));

grant select (id, full_name, avatar_url, email, role, seller_approval_status, is_blocked,
  phone, address_line1, address_line2, city, state, postal_code, country) on public.profiles to authenticated;
grant update (full_name, avatar_url, phone, address_line1, address_line2, city, state, postal_code, country, updated_at)
  on public.profiles to authenticated;

drop policy if exists athimart_admin_seller_avatar_insert on storage.objects;
create policy athimart_admin_seller_avatar_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'profile-avatars' and (select public.can_admin_edit_seller_profile(split_part(name, '/', 1))));
drop policy if exists athimart_admin_seller_avatar_read on storage.objects;
create policy athimart_admin_seller_avatar_read on storage.objects for select to authenticated
  using (bucket_id = 'profile-avatars' and (select public.can_admin_edit_seller_profile(split_part(name, '/', 1))));
drop policy if exists athimart_admin_seller_avatar_delete on storage.objects;
create policy athimart_admin_seller_avatar_delete on storage.objects for delete to authenticated
  using (bucket_id = 'profile-avatars' and (select public.can_admin_edit_seller_profile(split_part(name, '/', 1))));

notify pgrst, 'reload schema';
commit;
