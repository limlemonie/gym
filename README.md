# PPL Workout Tracker

A mobile-first, offline-capable workout tracker for a 6-day Push / Pull / Legs program.
React + Vite, data stored on your phone (`localStorage`). No backend and no account.

## Put it on your phone

1. Every push to `main` builds the app and publishes it with GitHub Pages
   (`.github/workflows/deploy.yml`). The first time, set
   **Settings → Pages → Source** to **GitHub Actions**.
   The app's address then shows on that page: `https://<user>.github.io/gym/`.
2. Open that address on your phone:
   - **iPhone:** in Safari, tap **Share → Add to Home Screen**.
   - **Android:** in Chrome, tap **⋮ → Install app** (or **Add to Home screen**).
3. Always open it from the home-screen icon. It works offline after the first visit.

## Your data

- Every tick, weight and reps entry is saved on the phone as you go. There's no save button.
- Data stays on that one phone. Use **Settings → Export backup** (or **Copy backup**) now and then,
  and **Import backup** to restore it on a new phone.
- Clearing the browser's site data, or deleting the home-screen app, deletes the data.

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
```

Data is stored under the `localStorage` keys `wt.sessions.v1` (logs), `wt.timer.v1` and `wt.settings.v1`.
