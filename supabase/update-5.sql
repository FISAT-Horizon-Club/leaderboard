-- UPDATE 5: a Setup stage before a competition starts.
-- Run in the Supabase SQL Editor, after update-4.sql.
-- Competitions you already have keep their status, teams and marks.

-- 1. New competitions begin in Setup. (Before, they were active immediately.)
create or replace function create_competition(p_name text, p_rounds jsonb) returns bigint
language plpgsql set search_path = public as $$
declare
  new_competition bigint;
  new_round bigint;
  item jsonb;
  place int;
begin
  if not is_admin() then
    raise exception 'Only an admin can do this';
  end if;
  if coalesce(trim(p_name), '') = '' or jsonb_array_length(p_rounds) = 0 then
    raise exception 'Add a name and at least one round';
  end if;

  insert into competitions (name, status) values (trim(p_name), 'setup')
  returning id into new_competition;

  for item, place in select value, ordinality from jsonb_array_elements(p_rounds) with ordinality loop
    if jsonb_array_length(item->'criteria') = 0 then
      raise exception 'Every round needs at least one criterion';
    end if;
    insert into rounds (competition_id, position, name, qualify_count)
    values (new_competition, place, item->>'name', (item->>'qualify_count')::int)
    returning id into new_round;

    insert into criteria (round_id, name, max_marks)
    select new_round, c->>'name', (c->>'max_marks')::numeric
    from jsonb_array_elements(item->'criteria') c;
  end loop;

  return new_competition;
end $$;

-- 2. The "Start competition" button.
create or replace function start_competition(p_id bigint) returns void
language plpgsql set search_path = public as $$
begin
  if not is_admin() then
    raise exception 'Only an admin can do this';
  end if;
  if not exists (select 1 from competitions where id = p_id and status = 'setup') then
    raise exception 'This competition has already started';
  end if;
  if (select count(*) from teams where competition_id = p_id) < 2 then
    raise exception 'Add at least 2 teams first';
  end if;
  update competitions set status = 'active' where id = p_id;
end $$;

-- 3. No marks or remarks during Setup. The other checks are the same as before.
create or replace function check_score() returns trigger
language plpgsql set search_path = public as $$
declare
  allowed numeric;
  locked boolean;
  stage text;
begin
  select c.max_marks, r.is_locked, k.status into allowed, locked, stage
  from criteria c
  join rounds r on r.id = c.round_id
  join competitions k on k.id = r.competition_id
  join teams t on t.competition_id = r.competition_id
  where c.id = new.criterion_id and t.id = new.team_id;

  if allowed is null then
    raise exception 'This team and criterion are not in the same competition';
  end if;
  if stage = 'setup' then
    raise exception 'The competition has not started yet';
  end if;
  if locked then
    raise exception 'This round is locked. Unlock it on the Qualify page first';
  end if;
  if new.marks > allowed then
    raise exception 'Marks cannot be more than %', allowed;
  end if;
  return new;
end $$;

create or replace function check_remark() returns trigger
language plpgsql set search_path = public as $$
begin
  if exists (select 1 from rounds r join competitions k on k.id = r.competition_id
             where r.id = new.round_id and k.status = 'setup') then
    raise exception 'The competition has not started yet';
  end if;
  if exists (select 1 from rounds where id = new.round_id and is_locked) then
    raise exception 'This round is locked. Unlock it on the Qualify page first';
  end if;
  return new;
end $$;

grant execute on function create_competition(text, jsonb), start_competition(bigint) to authenticated;

-- 4. Tell the public leaderboard straight away when a competition starts.
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime'
                   and schemaname = 'public' and tablename = 'competitions') then
    alter publication supabase_realtime add table public.competitions;
  end if;
end $$;
