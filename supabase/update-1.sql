-- UPDATE: final ranked by total score, winners, and creating competitions.
-- Run once in the Supabase SQL Editor. It keeps your teams and marks.

-- 1. Rounds are ranked by that round's score. The FINAL is ranked by the
--    total of all rounds.
create or replace view leaderboard with (security_invoker = true) as
with totals as (
  select
    r.competition_id, r.id as round_id, r.position, r.name as round_name,
    t.id as team_id, t.name as team_name,
    coalesce(sum(s.marks), 0) as round_score,
    count(s.marks) as criteria_scored,
    count(c.id) as criteria_total
  from rounds r
  join teams t on t.competition_id = r.competition_id
  left join criteria c on c.round_id = r.id
  left join scores s on s.criterion_id = c.id and s.team_id = t.id
  where r.position = 1 or exists (
    select 1 from round_results rr
    join rounds prev on prev.id = rr.round_id
    where rr.team_id = t.id and rr.status = 'qualified'
      and prev.competition_id = r.competition_id
      and prev.position = r.position - 1
  )
  group by r.id, t.id
),
with_total as (
  select
    totals.*,
    sum(round_score) over (partition by team_id order by position) as cumulative_score,
    position = (select max(x.position) from rounds x
                where x.competition_id = totals.competition_id) as is_final
  from totals
)
select
  w.competition_id, w.round_id, w.position, w.round_name, w.team_id, w.team_name,
  w.round_score, w.criteria_scored, w.criteria_total, w.cumulative_score,
  rank() over (
    partition by w.round_id
    order by case when w.is_final then w.cumulative_score else w.round_score end desc
  ) as rank,
  rr.status
from with_total w
left join round_results rr on rr.team_id = w.team_id and rr.round_id = w.round_id;

-- 2. In the final, "Advance Top N" picks the winners and finishes the competition.
create or replace function advance_top_n(p_round_id bigint, p_n int) returns void
language plpgsql set search_path = public as $$
declare
  has_next boolean;
begin
  if not is_admin() then
    raise exception 'Only an admin can do this';
  end if;
  if p_n is null or p_n < 1 then
    raise exception 'Choose at least 1 team';
  end if;
  if not exists (select 1 from leaderboard where round_id = p_round_id) then
    raise exception 'There are no teams in this round';
  end if;
  if exists (select 1 from leaderboard where round_id = p_round_id
             and (criteria_total = 0 or criteria_scored < criteria_total)) then
    raise exception 'Finish scoring every team first';
  end if;

  insert into round_results (team_id, round_id, status)
  select team_id, round_id, case when rank <= p_n then 'qualified' else 'eliminated' end
  from leaderboard where round_id = p_round_id
  on conflict (team_id, round_id) do update set status = excluded.status;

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

-- 3. The Setup page calls this. It saves the competition, its rounds and
--    their criteria together, so a mistake can't leave it half saved.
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

  insert into competitions (name, status) values (trim(p_name), 'active')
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

grant execute on function is_admin(), advance_top_n(bigint, int) to anon, authenticated;
grant execute on function create_competition(text, jsonb) to authenticated;

-- 4. The sample final had no number of winners. Make it 3.
update rounds r set qualify_count = 3
where qualify_count is null
  and position = (select max(x.position) from rounds x where x.competition_id = r.competition_id);
