# PPL Workout Tracker

A mobile-first, offline-capable workout tracker for a 6-day Push / Pull / Legs program.
React + Vite. Data is saved on your phone first (works offline) and synced to a
**Neon Postgres** database through a small API on **Vercel**, protected by your own passcode.

## Set up the database (once, about 5 minutes)

1. Sign in at [vercel.com](https://vercel.com) with GitHub, choose **Add New → Project**,
   import **limlemonie/gym** and press **Deploy** (the defaults are right; `vercel.json` sets them).
2. In the new project open **Storage → Create Database → Neon** (free plan), and connect it to
   the project. This creates the Neon database and adds `DATABASE_URL` for you.
3. In **Settings → Environment Variables** add `APP_PASSCODE` with a long passcode of your choosing.
4. **Deployments → ⋯ → Redeploy** so the new settings are used.
5. Open the Vercel address (`https://<project>.vercel.app`) on your phone, go to
   **Settings → Cloud sync**, leave *Sync server* empty, type your passcode and tap
   **Connect & upload**. Do the same on any other device.

The tables are created automatically on first use. You can see your data in the Neon console
(**Tables**, or the **SQL editor**), for example:

```sql
select s.date, l.exercise_id, l.set_index + 1 as set, l.weight_kg, l.reps
  from set_logs l join workout_sessions s on s.id = l.session_id
 where l.done order by s.date desc, l.exercise_id, l.set_index;
```

### How sync works

- Every tick and entry is saved on the phone instantly, then sent to Neon a few seconds later.
- Offline? It keeps working and catches up when you're back online or reopen the app.
- Same session edited on two devices: the most recent edit wins.
- **Delete all data** (Settings) deletes it on this device **and** in Neon; other devices clear on their next sync.
- **Disconnect this device** stops syncing; nothing is deleted.

### API

All calls need `Authorization: Bearer <APP_PASSCODE>`.

| Call | What it does |
|---|---|
| `GET /api/health` | Checks the passcode and the database |
| `GET /api/sessions?since=<cursor>` | Sessions changed since the cursor |
| `PUT /api/sessions` `{"sessions":[…]}` | Saves sessions (newer `updatedAt` wins) |
| `DELETE /api/sessions` | Deletes all workouts |

Tables: `workout_sessions` (one row per day + workout) and `set_logs` (one row per set).

## Put it on your phone

Use the **Vercel address** from above: it has the app and the sync API together.

The GitHub Pages copy still works too:

1. Every push to `main` builds the app and publishes it with GitHub Pages
   (`.github/workflows/deploy.yml`). The first time, set
   **Settings → Pages → Source** to **GitHub Actions**.
   The app's address then shows on that page: `https://<user>.github.io/gym/`.
2. Open that address on your phone:
   - **iPhone:** in Safari, tap **Share → Add to Home Screen**.
   - **Android:** in Chrome, tap **⋮ → Install app** (or **Add to Home screen**).
3. Always open it from the home-screen icon. It works offline after the first visit.

   To sync from it, enter your Vercel address as the *Sync server* in **Settings → Cloud sync**.

## Your data

- Every tick, weight and reps entry is saved on the phone as you go. There's no save button.
- With cloud sync on, it's also in Neon, so a new phone just connects and downloads everything.
- Without sync, data stays on that one phone: use **Settings → Export backup** now and then.

## Editing the program

Everything about the plan lives in [`src/data/program.json`](src/data/program.json):

- `schedule`: which workout runs on each weekday (`mon` … `sun`).
- `workouts.<id>.exercises`: `{ id, name, sets, reps, rest, repsNote? }`
  - `rest` is in seconds and drives the rest timer.
  - `id` links an exercise's history across days. Keep it the same when you rename an exercise.
- `workouts.<id>.warmup` / `cooldown`: `{ minutes, items: [...] }` checklists.
- A workout with `"type": "rest"` shows the rest-day screen with its `suggestions`.

Commit the change to `main` and the phone app picks it up the next time it's opened online.

## Run it locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/ (includes the service worker)
npm run preview    # serve dist/ locally to test the installable app
npm test           # API tests against an in-memory Postgres (no Neon needed)
```

To run the API locally against Neon, copy `.env.example` to `.env.local`, fill it in and use
`npx vercel dev`.

Data is stored under the `localStorage` keys `wt.sessions.v1` (logs), `wt.timer.v1` and `wt.settings.v1`; sync state is in `wt.sync.v1`.
