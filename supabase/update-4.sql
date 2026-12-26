-- UPDATE 4: judge accounts and event colours.
-- Run in the Supabase SQL Editor, after update-3.sql. It keeps all your data.

-- 1. JUDGES can log in and give marks and remarks, but nothing else.
create table if not exists judges (
  user_id uuid primary key references auth.users on delete cascade,
  name    text not null
);
alter table judges enable row level security;
revoke all on judges from anon, authenticated;   -- only the functions below can use it

-- "admin", "judge", or empty for everyone else.
create or replace function my_role() returns text
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.admins where user_id = auth.uid()) then 'admin'
    when exists (select 1 from public.judges where user_id = auth.uid()) then 'judge'
  end
$$;

create or replace function can_score() returns boolean
language sql stable set search_path = '' as $$
  select public.my_role() is not null
$$;

create or replace function list_judges() returns table (user_id uuid, name text, email text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can do this';
  end if;
  return query select j.user_id, j.name, u.email::text
    from public.judges j join auth.users u on u.id = j.user_id order by j.name;
end $$;

create or replace function add_judge(p_email text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  found_user uuid;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can do this';
  end if;
  if coalesce(trim(p_name), '') = '' then
    raise exception 'Enter the judge''s name';
  end if;
  select id into found_user from auth.users where lower(email) = lower(trim(p_email));
  if found_user is null then
    raise exception 'No login found for %. Create it in Supabase first', trim(p_email);
  end if;
  if exists (select 1 from public.admins where user_id = found_user) then
    raise exception 'This person is already an admin';
  end if;
  insert into public.judges (user_id, name) values (found_user, trim(p_name))
  on conflict (user_id) do update set name = excluded.name;
end $$;

create or replace function remove_judge(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can do this';
  end if;
  delete from public.judges where user_id = p_user_id;
end $$;

-- Judges may see a hidden competition, because they still need to score it.
drop policy if exists "read" on competitions;
create policy "read" on competitions for select using (is_public or can_score());

drop policy if exists "judge add" on scores;
create policy "judge add" on scores for insert to authenticated with check (can_score());
drop policy if exists "judge edit" on scores;
create policy "judge edit" on scores for update to authenticated using (can_score()) with check (can_score());

drop policy if exists "judge" on remarks;
create policy "judge" on remarks for all to authenticated using (can_score()) with check (can_score());

-- 2. EVENT COLOUR, such as #2563eb. Empty means the normal look.
alter table competitions add column if not exists accent text
  check (accent ~ '^#[0-9a-fA-F]{6}$');

grant execute on function my_role(), can_score() to anon, authenticated;
grant execute on function list_judges(), add_judge(text, text), remove_judge(uuid) to authenticated;
