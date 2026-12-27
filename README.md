# LDBoard

Judging and a live leaderboard for events with several rounds. Judges enter marks, teams are
ranked, and the best teams move on until the winners are announced.

Built with Next.js (App Router), TypeScript, Tailwind CSS and Supabase.

## What it does

- **Public:** live leaderboard with rounds, scores, status and Top 5 / Top 3 filters
- **Stages:** Setup, Active and Finished. Judging opens when the admin starts the competition
- **Judging:** marks for each criterion, checked against the maximum, plus private remarks
- **Shortlisting:** Top N is chosen automatically, and the admin can change the choice
- **Locking:** a round's marks can't change after its teams are chosen, unless it is unlocked
- **Competitions:** any number of rounds and criteria, editing, history and export
- **Judges:** their own logins, which can only give marks and remarks
- **Sharing:** public link with a QR code, embedding, printing or PDF, and a read-only API
- **Safety:** the database checks who may change what, and every score change is recorded

## How ranking works

- Each round is ranked by that round's score.
- The final is ranked by the total of all rounds.
- Teams with equal scores share a rank.

## Setup

1. Create a Supabase project and turn off public sign-ups.
2. In the SQL Editor, run these files from `supabase/` in order:
   `schema.sql`, `update-1.sql`, `update-2.sql`, `update-3.sql`, `update-4.sql`,
   `update-5.sql`.
   Run `seed.sql` as well if you want sample data.
3. Under Authentication > Users, add a user. Then make that user the admin:

   ```sql
   insert into admins select id from auth.users where email = 'you@example.com';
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
| `/embed` | Leaderboard without the menu, for other websites |
| `/api/leaderboard` | Rankings as JSON |
| `/login` | Login for admins and judges |
| `/admin` | Dashboard: current round and what to do next |
| `/admin/teams` | Add and delete teams |
| `/admin/scoring` | Enter marks and remarks |
| `/admin/qualify` | Choose who moves on, announce winners, unlock a round |
| `/admin/judges` | Add and remove judges |
| `/admin/share` | Link, QR code, embed code and event colour |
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
