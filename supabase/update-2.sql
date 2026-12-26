-- UPDATE 2: locking rounds, choosing teams by hand, and hiding the leaderboard.
-- Run in the Supabase SQL Editor, after update-1.sql. It keeps your teams and marks.

-- 1. LOCKING. A round locks when its teams are sent through.
alter table rounds add column if not exists is_locked boolean not null default false;

-- Rounds that already have results should be locked.
update rounds set is_locked = true
where id in (select round_id from round_results);

-- Same check as before, plus: no changes to marks in a locked round.
create or replace function check_score() returns trigger
language plpgsql set search_path = public as $$
declare
  allowed numeric;
  locked boolean;
begin
  select c.max_marks, r.is_locked into allowed, locked
  from criteria c
  join rounds r on r.id = c.round_id
  join teams t on t.competition_id = r.competition_id
  where c.id = new.criterion_id and t.id = new.team_id;

  if allowed is null then
    raise exception 'This team and criterion are not in the same competition';
  end if;
  if locked then
    raise exception 'This round is locked. Unlock it on the Qualify page first';
  end if;
  if new.marks > allowed then
    raise exception 'Marks cannot be more than %', allowed;
  end if;
  return new;
end $$;

-- Remarks follow the same rule.
create or replace function check_remark() returns trigger
language plpgsql set search_path = public as $$
begin
  if exists (select 1 from rounds where id = new.round_id and is_locked) then
    raise exception 'This round is locked. Unlock it on the Qualify page first';
  end if;
  return new;
end $$;

drop trigger if exists check_remark on remarks;
create trigger check_remark before insert or update on remarks
for each row execute function check_remark();

-- A team can't join after the first round is locked, because it would have no marks.
create or replace function check_new_team() returns trigger
language plpgsql set search_path = public as $$
begin
  if exists (select 1 from rounds
             where competition_id = new.competition_id and position = 1 and is_locked) then
    raise exception 'The first round is already locked, so new teams can''t join';
  end if;
  return new;
end $$;

drop trigger if exists check_new_team on teams;
create trigger check_new_team before insert on teams
for each row execute function check_new_team();

-- 2. CHOOSING TEAMS. The admin sends a list of teams. They qualify, the rest
--    are eliminated, the round locks, and the next round opens.
create or replace function qualify_teams(p_round_id bigint, p_team_ids bigint[]) returns void
language plpgsql set search_path = public as $$
declare
  has_next boolean;
begin
  if not is_admin() then
    raise exception 'Only an admin can do this';
  end if;
  if exists (select 1 from rounds where id = p_round_id and is_locked) then
    raise exception 'This round is locked. Unlock it first';
  end if;
  if coalesce(cardinality(p_team_ids), 0) = 0 then
    raise exception 'Choose at least 1 team';
  end if;
  if exists (select 1 from unnest(p_team_ids) as chosen(id)
             where not exists (select 1 from leaderboard l
                               where l.round_id = p_round_id and l.team_id = chosen.id)) then
    raise exception 'One of the chosen teams is not in this round';
  end if;
  if exists (select 1 from leaderboard where round_id = p_round_id
             and (criteria_total = 0 or criteria_scored < criteria_total)) then
    raise exception 'Finish scoring every team first';
  end if;

  insert into round_results (team_id, round_id, status)
  select team_id, round_id,
         case when team_id = any (p_team_ids) then 'qualified' else 'eliminated' end
  from leaderboard where round_id = p_round_id
  on conflict (team_id, round_id) do update set status = excluded.status;

  update rounds set is_locked = true where id = p_round_id;

  select exists (
    select 1 from rounds r
    join rounds n on n.competition_id = r.competition_id and n.position = r.position + 1
    where r.id = p_round_id
  ) into has_next;

  update competitions c
  set current_round = case when has_next then r.position + 1 else r.position end,
      status = case when has_next then 'active' else 'finished' end
  from rounds r
  where r.id = p_round_id and c.id = r.competition_id;
end $$;

-- "Top N" is now just a quick way to choose the teams.
create or replace function advance_top_n(p_round_id bigint, p_n int) returns void
language sql set search_path = public as $$
  select qualify_teams(p_round_id, array(
    select team_id from leaderboard where round_id = p_round_id and rank <= p_n
  ));
$$;

-- Unlocking goes back to that round. Results of that round and later ones are
-- cleared, so an old "qualified" can never stay behind. Marks are kept.
create or replace function unlock_round(p_round_id bigint) returns void
language plpgsql set search_path = public as $$
declare
  target rounds%rowtype;
begin
  if not is_admin() then
    raise exception 'Only an admin can do this';
  end if;
  select * into target from rounds where id = p_round_id;
  if not found then
    raise exception 'Round not found';
  end if;

  delete from round_results where round_id in (
    select id from rounds
    where competition_id = target.competition_id and position >= target.position
  );
  update rounds set is_locked = false
  where competition_id = target.competition_id and position >= target.position;
  update competitions set current_round = target.position, status = 'active'
  where id = target.competition_id;
end $$;

-- 3. HIDING THE LEADERBOARD. The rules in schema.sql already stop the public from
--    reading a hidden competition. This only tells the page to say "hidden".
create or replace function newest_is_hidden() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select not is_public from public.competitions order by id desc limit 1), false)
$$;

grant execute on function newest_is_hidden() to anon, authenticated;
grant execute on function qualify_teams(bigint, bigint[]), unlock_round(bigint) to authenticated;
