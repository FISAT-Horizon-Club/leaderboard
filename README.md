# LDBoard

Judging and a live leaderboard for events with several rounds. Judges enter marks, teams are
ranked, and the best teams move on until the winners are announced.

Built with Next.js (App Router), TypeScript, Tailwind CSS and Supabase.

## What it does

- **Public:** live leaderboard with rounds, scores, status and Top 5 / Top 3 filters
- **Judging:** marks for each criterion, checked against the maximum, plus private remarks
- **Shortlisting:** Top N is chosen automatically, and the admin can change the choice
- **Locking:** a round's marks can't change after its teams are chosen, unless it is unlocked
- **Competitions:** any number of rounds and criteria, editing, history and export
- **Safety:** only admins can change data, and every score change is recorded

## How ranking works

- Each round is ranked by that round's score.
- The final is ranked by the total of all rounds.
- Teams with equal scores share a rank.

## Setup

1. Create a Supabase project and turn off public sign-ups.
2. In the SQL Editor, run these files from `supabase/` in order:
   `schema.sql`, `update-1.sql`, `update-2.sql`, `update-3.sql`.
   Run `seed.sql` as well if you want sample data.
3. Under Authentication > Users, add a user. Then make every user an admin:

   ```sql
   insert into admins select id from auth.users on conflict do nothing;
   ```

4. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key.
5. Start the website:

   ```bash
   npm install
   npm run dev
   ```

Open http://localhost:3000. A user added as `team@ldboard.test` can log in as `team`.

## Pages

| Route | What it is for |
| --- | --- |
| `/` | Home |
| `/leaderboard` | Public leaderboard |
| `/login` | Admin login |
| `/admin` | Dashboard: current round and what to do next |
| `/admin/teams` | Add and delete teams |
| `/admin/scoring` | Enter marks and remarks |
| `/admin/qualify` | Choose who moves on, announce winners, unlock a round |
| `/admin/history` | Open, export, reuse or delete competitions |
| `/admin/setup` | New competition |
| `/admin/edit` | Edit the open competition |
| `/admin/changes` | Record of score changes |

## Checks

```bash
npm run lint
npm run typecheck
npm run build
```
