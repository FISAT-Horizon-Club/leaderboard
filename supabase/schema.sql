-- LEADERBOARD + JUDGING: DATABASE
-- Run this ONCE in a new Supabase project: SQL Editor > New query > paste > Run.
-- Then run update-1.sql, and seed.sql if you want sample data.

-- ========== 1. TABLES ==========
-- "references" is a foreign key: it links a row to a row in another table.
-- "on delete cascade" means deleting a competition also deletes everything in it.

create table competitions (
  id            bigint generated always as identity primary key,
  name          text not null,
  status        text not null default 'setup' check (status in ('setup', 'active', 'finished')),
  is_public     boolean not null default true,   -- false hides it from the public
  current_round int not null default 1           -- matches rounds.position
);

create table rounds (
  id             bigint generated always as identity primary key,
  competition_id bigint not null references competitions on delete cascade,
  position       int not null,                   -- 1 = first round, 2 = second...
  name           text not null,
  qualify_count  int check (qualify_count > 0),  -- 5 means Top 5 go through; empty for the final
  unique (competition_id, position)
);

create table criteria (
  id        bigint generated always as identity primary key,
  round_id  bigint not null references rounds on delete cascade,
  name      text not null,
  max_marks numeric not null check (max_marks > 0)
);

create table teams (
  id             bigint generated always as identity primary key,
  competition_id bigint not null references competitions on delete cascade,
  name           text not null,
  unique (competition_id, name)                  -- no duplicate team names
);

-- One row = one team's marks for one criterion.
create table scores (
  team_id      bigint not null references teams on delete cascade,
  criterion_id bigint not null references criteria on delete cascade,
  marks        numeric not null check (marks >= 0),
  primary key (team_id, criterion_id)            -- so editing replaces, never duplicates
);

-- Who went through after each round.
create table round_results (
  team_id  bigint not null references teams on delete cascade,
  round_id bigint not null references rounds on delete cascade,
  status   text not null check (status in ('qualified', 'eliminated')),
  primary key (team_id, round_id)
);

-- Judge's comments. A separate table so that the public can't read them.
create table remarks (
  team_id  bigint not null references teams on delete cascade,
  round_id bigint not null references rounds on delete cascade,
  comment  text not null,
  primary key (team_id, round_id)
);

-- Which logged-in users are admins.
create table admins (
  user_id uuid primary key references auth.users on delete cascade
);

-- ========== 2. CHECK MARKS BEFORE SAVING ==========
-- A trigger runs automatically whenever a score is added or edited.

create function check_score() returns trigger
language plpgsql set search_path = public as $$
declare
  allowed numeric;
begin
  select c.max_marks into allowed
  from criteria c
  join rounds r on r.id = c.round_id
  join teams t on t.competition_id = r.competition_id
  where c.id = new.criterion_id and t.id = new.team_id;

  if allowed is null then
    raise exception 'This team and criterion are not in the same competition';
  end if;
  if new.marks > allowed then
    raise exception 'Marks cannot be more than %', allowed;
  end if;
  return new;
end $$;

create trigger check_score before insert or update on scores
for each row execute function check_score();

-- ========== 3. LEADERBOARD ==========
-- A view is a saved query you can read like a table. Totals and ranks are
-- worked out fresh each time, so they always match the scores.
-- Round 1 has every team. Later rounds have only teams that qualified.

create view leaderboard with (security_invoker = true) as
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
)
select
  totals.*,
  sum(round_score) over (partition by totals.team_id order by position) as cumulative_score,
  rank() over (partition by totals.round_id order by round_score desc) as rank,
  rr.status
from totals
left join round_results rr
  on rr.team_id = totals.team_id and rr.round_id = totals.round_id;

-- ========== 4. "ADVANCE TOP N" BUTTON ==========
-- Marks the top N as qualified, the rest as eliminated, and opens the next round.
-- If teams tie on the last place, all of them go through.

create function advance_top_n(p_round_id bigint, p_n int) returns void
language plpgsql set search_path = public as $$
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

  update competitions c set current_round = r.position + 1
  from rounds r
  where r.id = p_round_id and c.id = r.competition_id
    and exists (select 1 from rounds n
                where n.competition_id = c.id and n.position = r.position + 1);
end $$;

-- ========== 5. WHO CAN DO WHAT (ROW LEVEL SECURITY) ==========

-- True if the person logged in is in the admins table.
create function is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

alter table competitions  enable row level security;
alter table rounds        enable row level security;
alter table criteria      enable row level security;
alter table teams         enable row level security;
alter table scores        enable row level security;
alter table round_results enable row level security;
alter table remarks       enable row level security;
alter table admins        enable row level security;  -- no rules below = nobody can touch it from the app

-- anon = not logged in, authenticated = logged in.
grant select on competitions, rounds, criteria, teams, scores, round_results, leaderboard
  to anon, authenticated;
grant insert, update, delete on competitions, rounds, criteria, teams, scores, round_results
  to authenticated;
grant select, insert, update, delete on remarks to authenticated;

-- Public can read public competitions, and anything belonging to one.
create policy "read" on competitions  for select using (is_public or is_admin());
create policy "read" on rounds        for select using (exists (select 1 from competitions c where c.id = competition_id));
create policy "read" on teams         for select using (exists (select 1 from competitions c where c.id = competition_id));
create policy "read" on criteria      for select using (exists (select 1 from rounds r where r.id = round_id));
create policy "read" on scores        for select using (exists (select 1 from teams t where t.id = team_id));
create policy "read" on round_results for select using (exists (select 1 from teams t where t.id = team_id));

-- Only admins can add, edit or delete.
create policy "admin" on competitions  for all to authenticated using (is_admin()) with check (is_admin());
create policy "admin" on rounds        for all to authenticated using (is_admin()) with check (is_admin());
create policy "admin" on criteria      for all to authenticated using (is_admin()) with check (is_admin());
create policy "admin" on teams         for all to authenticated using (is_admin()) with check (is_admin());
create policy "admin" on scores        for all to authenticated using (is_admin()) with check (is_admin());
create policy "admin" on round_results for all to authenticated using (is_admin()) with check (is_admin());
create policy "admin" on remarks       for all to authenticated using (is_admin()) with check (is_admin());

-- ========== 6. LIVE UPDATES ==========
-- Tells Supabase to announce changes in these tables, so that the public
-- leaderboard refreshes by itself. Safe to run more than once.

do $$
declare
  t text;
begin
  foreach t in array array['scores', 'round_results', 'rounds'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime'
                     and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
