-- SAMPLE DATA. Run once, after schema.sql.
-- To remove it later: delete from competitions where name = 'Demo Hackathon';

insert into competitions (name, status) values ('Demo Hackathon', 'active');

insert into rounds (competition_id, position, name, qualify_count)
select c.id, v.position, v.name, v.qualify_count
from competitions c,
  (values (1, 'Idea Round', 5), (2, 'Prototype Round', 3), (3, 'Final', 3))
    as v(position, name, qualify_count)
where c.name = 'Demo Hackathon';

insert into criteria (round_id, name, max_marks)
select r.id, v.name, v.max_marks
from rounds r
join competitions c on c.id = r.competition_id and c.name = 'Demo Hackathon',
  (values ('Innovation', 10), ('Execution', 10), ('Presentation', 5)) as v(name, max_marks);

insert into teams (competition_id, name)
select c.id, v.name
from competitions c,
  (values ('Team Alpha'), ('Team Beta'), ('Team Gamma'), ('Team Delta'),
          ('Team Omega'), ('Team Nova'), ('Team Orbit')) as v(name)
where c.name = 'Demo Hackathon';

-- Round 1 marks
insert into scores (team_id, criterion_id, marks)
select t.id, cr.id, v.marks
from (values
  ('Team Alpha', 'Innovation', 9), ('Team Alpha', 'Execution', 8), ('Team Alpha', 'Presentation', 4),
  ('Team Beta',  'Innovation', 7), ('Team Beta',  'Execution', 9), ('Team Beta',  'Presentation', 3),
  ('Team Gamma', 'Innovation', 8), ('Team Gamma', 'Execution', 9), ('Team Gamma', 'Presentation', 5),
  ('Team Delta', 'Innovation', 6), ('Team Delta', 'Execution', 6), ('Team Delta', 'Presentation', 4),
  ('Team Omega', 'Innovation', 5), ('Team Omega', 'Execution', 7), ('Team Omega', 'Presentation', 3),
  ('Team Nova',  'Innovation', 6), ('Team Nova',  'Execution', 5), ('Team Nova',  'Presentation', 2),
  ('Team Orbit', 'Innovation', 4), ('Team Orbit', 'Execution', 5), ('Team Orbit', 'Presentation', 3)
) as v(team, criterion, marks)
join competitions c on c.name = 'Demo Hackathon'
join teams t on t.name = v.team and t.competition_id = c.id
join rounds r on r.competition_id = c.id and r.position = 1
join criteria cr on cr.round_id = r.id and cr.name = v.criterion;
