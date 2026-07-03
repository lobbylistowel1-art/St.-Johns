# Setup Guide — Knights Of St. John International, Christ the King Commandery No: 393-Sunyani

This site is now wired to your Supabase project:
`https://prihehrvefbccyytjuke.supabase.co`

Before the site will work fully, do these **two one-time steps** in your Supabase dashboard:

## 1. Create the database tables

1. Go to your Supabase project → **SQL Editor** → **New query**
2. Open `supabase-schema.sql` (in this same folder), copy all of it, paste it into the editor
3. Click **Run**

This creates three tables — `members`, `dues_receipts`, `transactions` — with Row Level Security set up so that:
- Anyone can submit the public registration form (INSERT into `members` only)
- Only signed-in admins can view/edit/delete anything

It also seeds 3 sample members so you can see the admin panel populated immediately (safe to delete later from the Members tab).

## 2. Create your admin login

1. Go to **Authentication → Users → Add user → Create new user**
2. Enter an email (e.g. `admin@commandery393.org`) and a password
3. Save — that's the account you'll use to sign in on the **Admin** tab of the site

You can change this password anytime from the site itself: **Admin → My Account → Change Password**.

(Since you asked for a single shared admin login, just create the one user above. If later you want separate logins per officer, add more users the same way — they'll all have full admin access under the current policies.)

## What's connected to Supabase

| Feature | Behavior |
|---|---|
| Public registration form | Inserts directly into the `members` table (no login required) |
| Admin sign-in | Real Supabase Auth (email + password), with show/hide password toggle |
| Dues Receipts (admin) | Full CRUD against `dues_receipts` table |
| Transactions (admin) | Full CRUD against `transactions` table |
| Members by Rank (admin) | Reads/deletes from `members` table, filterable by rank |
| Change Password (admin) | Uses `supabase.auth.updateUser()` to update your own login password |
| Loading dialogs | Material 3 spinner overlay + button spinners + skeleton loaders appear during every network call |

## Notes / things you may want to customize

- **Officer names & phone numbers** on the dashboard are still sample placeholders (not stored in Supabase) — edit the `SAMPLE_OFFICERS` array near the top of `app.js` with your commandery's real executives.
- Your Supabase **anon key** is public by design (it's meant to be embedded in front-end code) — security is enforced by the Row Level Security policies in `supabase-schema.sql`, not by hiding the key.
- If you ever rotate your Supabase project or anon key, update the `SUPABASE_URL` / `SUPABASE_ANON_KEY` constants near the bottom of `index.html`.
