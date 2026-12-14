# Backend (Supabase)

The app reads its data from a Supabase Postgres database. If Supabase isn't
set up on your machine, it falls back to `src/data/mockData.js`, so you can
always run the frontend without any of this.

**Hosted demo project:** `the-clubhouse-risk`, project ref
`ayjvparjsigngdqftgfq`
([Supabase dashboard](https://supabase.com/dashboard/project/ayjvparjsigngdqftgfq),
URL `https://ayjvparjsigngdqftgfq.supabase.co`). Its schema and demo seed are
loaded. The seed contains fictional sample accounts and bets, not data copied
from the previous project. To connect your machine, see `TEAMMATE_SETUP.txt`.

## What's in here

| File | What it does |
|---|---|
| `migrations/` | Every schema or data change, in order. The CLI tracks which ones the live database already has. |
| `migrations/20261005000000_initial_schema.sql` | Tables, leaderboard view, security rules |
| `migrations/20261211000100_accounts_and_betting.sql` | Sign-up profiles, secure betting, admin creation/settlement, and points history |
| `seed.sql` | Demo data (same players, events and bets as `mockData.js`). Only loaded into a brand-new database. |
| `config.toml` | Supabase CLI settings, created by `supabase init` |

**Tables:**

- `profiles`: players, with balance, year/major and points history
- `events`: things you can bet on
- `event_options`: the choices for each event (VT / UVA, Yes / No, ...)
- `bets`: each player's stake, the probability captured when they bet, and the result
- `points_history`: balance snapshots for the points chart

The `leaderboard` view ranks every profile by balance.

## Accounts and betting

The new migration adds the basic account and betting features:

- Supabase Auth creates a `profiles` row automatically. New accounts start
  with 1,000 points and the `user` role.
- `place_bet` checks the signed-in user, event deadline, and balance, then
  deducts the stake and saves the selected probability in one transaction.
- Event option probabilities are whole percentages that add up to 100. A
  winning bet is paid using the saved probability, so later changes cannot
  alter an existing bet.
- `create_event` and `settle_event` are admin-only database functions.
  Settlement pays winning bets and writes points-history snapshots.
- Row Level Security keeps real bets private and prevents browser clients
  from directly editing profiles, balances, events, or bets. The `jd` demo
  bets remain readable when the app is in its signed-out demo mode.

The browser uses only the publishable key. Never add a Supabase `service_role`
or secret key to `.env.local` or frontend code.

To promote an account, use the Supabase SQL editor as a trusted project
operator (not from the app):

```sql
update public.profiles
set role = 'admin'
where username = 'your_username';
```

The profile username gets a short unique suffix during sign-up. Use the
username shown in `profiles` for this one-time role change.

## How the frontend uses it

- `src/lib/supabase.js` creates the client from `.env.local`.
- `src/data/api.js` runs the queries and converts rows into the same shapes
  as `mockData.js`.
- `src/data/DataProvider.jsx` loads everything once at startup. Components
  read it with `const { events, leaderboard, currentUser, myBetEventIds } = useData();`.

When no one is signed in, the seeded player `jd` is treated as the demo
account. The header includes sign-up, sign-in, and sign-out controls, and
selecting an open event option reveals the stake form. Admin event creation
and settlement are available through the API, but do not yet have UI screens.

When an Auth session exists, the adapter loads that account's profile and
private bets instead. Database functions enforce the write rules even when
called directly.

## Changing the database

All changes, to the schema or to the data, go through migration files and
the Supabase CLI. **Never paste a migration into the dashboard's SQL Editor.**
The CLI records which migrations the live database has, and SQL run in the
editor isn't recorded. The next `db push` would try to run it again and fail.

From the project root:

```bash
npx supabase login                                     # once per computer
npx supabase link --project-ref ayjvparjsigngdqftgfq   # once per clone
npx supabase migration new describe_your_change
#   -> write your SQL in the new file in supabase/migrations/
npx supabase db push --dry-run                         # shows what would run
npx supabase db push
```

Test locally before pushing. Check with the team before `db push`; it changes
the shared database for everyone. Commit the migration file in the same PR
as the code that needs it.

To apply and verify the migration against a local Supabase test database:

```bash
npx supabase start
npx supabase db reset
```

`db reset` rebuilds the local database from every migration and then runs
`seed.sql`. Try signing up a user, placing a bet before an event closes,
and settling an expired event as an admin. Use `supabase start` without
linking for local testing; do not use `db push` for this test.

If someone did run a migration in the SQL Editor, mark it as applied so
`db push` skips it:

```bash
npx supabase migration repair --status applied <timestamp_from_file_name>
```

### Changing the demo data

Editing `seed.sql` does **not** change the live database. The seed only
runs when a database is created from scratch, and running it again fails
on duplicate usernames. To change the demo data, do all three:

1. Write a migration with the `UPDATE` / `INSERT` / `DELETE` statements and
   `db push` it. This updates the live database.
2. Make the same change in `seed.sql`, so a fresh database matches.
3. Make the same change in `src/data/mockData.js`, so mock mode matches.

## Setting up a brand-new project (not needed for ours)

Only needed if you ever start over with a new Supabase project:

```bash
npx supabase login
npx supabase link --project-ref <new_project_ref>
npx supabase db push --include-seed   # runs all migrations, then seed.sql
```

Then update the project ref in this file and in `TEAMMATE_SETUP.txt`, and
everyone's `.env.local`.
