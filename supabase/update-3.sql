-- UPDATE 3: history, editing a competition, and a record of score changes.
-- Run in the Supabase SQL Editor, after update-2.sql. It keeps all your data.

-- 1. HISTORY. The website shows the competition that was opened last.
alter table competitions add column if not exists opened_at timestamptz not null default now();
alter table competitions add column if not exists created_at timestamptz;
alter table competitions alter column created_at set default now();

create or replace function open_competition(p_id bigint) returns void
language plpgsql set search_path = public as $$
begin
  if not is_admin() then
    raise exception 'Only an admin can do this';
  end if;
  update competitions set opened_at = clock_timestamp() where id = p_id;
  if not found then
    raise exception 'Competition not found';
  end if;
end $$;

create or replace function newest_is_hidden() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select not is_public from public.competitions
                   order by opened_at desc, id desc limit 1), false)
$$;

-- 2. SCORE CHANGES. Every new or changed mark is written down automatically.
--    Names are copied, so the record still makes sense if a team is renamed.
create table if not exists score_log (
  id             bigint generated always as identity primary key,
  competition_id bigint not null references competitions on delete cascade,
  changed_at     timestamptz not null default now(),
  changed_by     text,
  round_name     text not null,
  team_name      text not null,
  criterion_name text not null,
  old_marks      numeric,          -- empty when the mark is new
  new_marks      numeric not null
);

alter table score_log enable row level security;
revoke all on score_log from anon, authenticated;
grant select on score_log to authenticated;    -- read only: nobody can edit the record
drop policy if exists "admin" on score_log;
create policy "admin" on score_log for select to authenticated using (is_admin());

-- "security definer" lets the trigger write here even though users can't.
create or replace function log_score() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.marks = new.marks then
    return new;
  end if;
  insert into public.score_log
    (competition_id, changed_by, round_name, team_name, criterion_name, old_marks, new_marks)
  select r.competition_id,
         (select u.email from auth.users u where u.id = auth.uid()),
         r.name, t.name, c.name,
         case when tg_op = 'UPDATE' then old.marks end,
         new.marks
  from public.criteria c
  join public.rounds r on r.id = c.round_id
  join public.teams t on t.id = new.team_id
  where c.id = new.criterion_id;
  return new;
end $$;

drop trigger if exists log_score on scores;
create trigger log_score after insert or update on scores
for each row execute function log_score();

-- 3. EDITING. Saves the whole form at once, and refuses anything that would
--    break marks that were already given.
create or replace function update_competition(p_id bigint, p_name text, p_rounds jsonb) returns void
language plpgsql set search_path = public as $$
declare
  old_ids bigint[];
  new_ids bigint[];
  item jsonb;
  place int;
  crit jsonb;
  rid bigint;
  cid bigint;
  kept bigint[];
  current_max numeric;
  locked boolean;
begin
  if not is_admin() then
    raise exception 'Only an admin can do this';
  end if;
  if coalesce(trim(p_name), '') = '' or jsonb_array_length(p_rounds) = 0 then
    raise exception 'Add a name and at least one round';
  end if;

  select array_agg(id order by position) into old_ids from rounds where competition_id = p_id;
  if old_ids is null then
    raise exception 'Competition not found';
  end if;
  select array_agg((value->>'id')::bigint order by ordinality) into new_ids
  from jsonb_array_elements(p_rounds) with ordinality;

  if exists (select 1 from unnest(new_ids) as n(id) where n.id is not null and n.id <> all (old_ids)) then
    raise exception 'A round does not belong to this competition';
  end if;
  if exists (select 1 from rounds where competition_id = p_id and is_locked)
     and new_ids is distinct from old_ids then
    raise exception 'Rounds can''t be added or removed after a round is locked';
  end if;
  if exists (select 1 from scores s join criteria c on c.id = s.criterion_id
             join rounds r on r.id = c.round_id
             where r.competition_id = p_id
               and not exists (select 1 from unnest(new_ids) as n(id) where n.id = r.id)) then
    raise exception 'You can''t remove a round that already has marks';
  end if;

  update competitions set name = trim(p_name) where id = p_id;
  delete from rounds where competition_id = p_id
    and not exists (select 1 from unnest(new_ids) as n(id) where n.id = rounds.id);
  update rounds set position = position + 1000 where competition_id = p_id;  -- make space to reorder

  for item, place in select value, ordinality from jsonb_array_elements(p_rounds) with ordinality loop
    if jsonb_array_length(item->'criteria') = 0 then
      raise exception 'Every round needs at least one criterion';
    end if;

    rid := (item->>'id')::bigint;
    if rid is null then
      insert into rounds (competition_id, position, name, qualify_count)
      values (p_id, place, item->>'name', (item->>'qualify_count')::int)
      returning id, is_locked into rid, locked;
    else
      update rounds set position = place, name = item->>'name',
                        qualify_count = (item->>'qualify_count')::int
      where id = rid returning is_locked into locked;
    end if;

    -- Criteria that were taken out of the form.
    select coalesce(array_agg((value->>'id')::bigint) filter (where value->>'id' is not null), '{}')
    into kept from jsonb_array_elements(item->'criteria');
    if exists (select 1 from criteria where round_id = rid and id <> all (kept)
               and (locked or exists (select 1 from scores where criterion_id = criteria.id))) then
      raise exception 'You can''t remove a criterion that already has marks';
    end if;
    delete from criteria where round_id = rid and id <> all (kept);

    for crit in select value from jsonb_array_elements(item->'criteria') loop
      cid := (crit->>'id')::bigint;
      if cid is null then
        if locked then
          raise exception 'You can''t add a criterion to a locked round';
        end if;
        insert into criteria (round_id, name, max_marks)
        values (rid, crit->>'name', (crit->>'max_marks')::numeric);
      else
        select max_marks into current_max from criteria where id = cid and round_id = rid;
        if not found then
          raise exception 'A criterion does not belong to this round';
        end if;
        if locked and current_max <> (crit->>'max_marks')::numeric then
          raise exception 'You can''t change maximum marks in a locked round';
        end if;
        if exists (select 1 from scores where criterion_id = cid
                   and marks > (crit->>'max_marks')::numeric) then
          raise exception 'A team already has more than % for "%"', crit->>'max_marks', crit->>'name';
        end if;
        update criteria set name = crit->>'name', max_marks = (crit->>'max_marks')::numeric
        where id = cid;
      end if;
    end loop;
  end loop;
end $$;

grant execute on function newest_is_hidden() to anon, authenticated;
grant execute on function open_competition(bigint), update_competition(bigint, text, jsonb) to authenticated;
