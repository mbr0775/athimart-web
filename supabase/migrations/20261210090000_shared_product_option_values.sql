-- Keep seller/admin-entered colours and import origins available to future sellers,
-- even when the original product is later edited or removed.
begin;

create table if not exists public.product_option_values (
  kind text not null check (kind in ('colour', 'import_country', 'import_origin')),
  value text not null check (value = btrim(value) and char_length(value) between 1 and 240 and value !~ '[[:cntrl:]]'),
  normalized_value text generated always as (lower(regexp_replace(btrim(value), '\s+', ' ', 'g'))) stored,
  created_at timestamptz not null default now(),
  primary key (kind, normalized_value),
  check (kind <> 'colour' or (char_length(value) <= 48 and position(',' in value) = 0)),
  check (kind <> 'import_country' or char_length(value) <= 100)
);

create or replace function public.can_read_product_options()
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_blocked = true)
  and (exists (select 1 from public.user_roles r where r.user_id = (select auth.uid()) and r.role::text = 'admin')
    or exists (select 1 from public.profiles p where p.id = (select auth.uid())
      and p.role::text in ('seller', 'vendor') and p.seller_approval_status::text = 'approved'));
$$;
revoke all on function public.can_read_product_options() from public, anon, authenticated;
grant execute on function public.can_read_product_options() to authenticated;

alter table public.product_option_values enable row level security;
revoke all on public.product_option_values from public, anon, authenticated;
grant select on public.product_option_values to authenticated;
drop policy if exists product_options_read on public.product_option_values;
create policy product_options_read on public.product_option_values for select to authenticated
  using ((select public.can_read_product_options()));

create or replace function public.remember_product_option_values()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.product_option_values (kind, value)
  select kind, regexp_replace(btrim(raw #>> '{}'), '\s+', ' ', 'g')
  from (values
    ('colour', new.attributes -> 'variant_options' -> 'colour', 48),
    ('import_country', new.attributes -> 'Import country', 100),
    ('import_origin', new.attributes -> 'Imported from', 240)
  ) as options(kind, raw, max_length)
  where jsonb_typeof(raw) = 'string' and char_length(btrim(raw #>> '{}')) between 1 and max_length
    and (raw #>> '{}') !~ '[[:cntrl:]]' and (kind <> 'colour' or position(',' in (raw #>> '{}')) = 0)
  on conflict (kind, normalized_value) do nothing;
  return new;
end;
$$;
revoke all on function public.remember_product_option_values() from public, anon, authenticated;
drop trigger if exists remember_product_option_values on public.products;
create trigger remember_product_option_values after insert or update of attributes on public.products
  for each row execute function public.remember_product_option_values();

-- Include options from existing products without rewriting product rows.
insert into public.product_option_values (kind, value)
select distinct kind, regexp_replace(btrim(raw #>> '{}'), '\s+', ' ', 'g')
from public.products p cross join lateral (values
  ('colour', p.attributes -> 'variant_options' -> 'colour', 48),
  ('import_country', p.attributes -> 'Import country', 100),
  ('import_origin', p.attributes -> 'Imported from', 240)
) as options(kind, raw, max_length)
where jsonb_typeof(raw) = 'string' and char_length(btrim(raw #>> '{}')) between 1 and max_length
  and (raw #>> '{}') !~ '[[:cntrl:]]' and (kind <> 'colour' or position(',' in (raw #>> '{}')) = 0)
on conflict (kind, normalized_value) do nothing;

notify pgrst, 'reload schema';
commit;
