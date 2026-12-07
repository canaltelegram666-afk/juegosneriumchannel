# Cookie Defense API — Cloudflare Worker

- **Worker:** `cookie-defense-api`
- **URL:** `https://cookie-defense-api.canaltelegram666.workers.dev`
- **Source:** `src/index.js`
- **Database:** Neon project `COOKIE-DEFENSE-HOLIDAY-SIEGE`, database `cookie_defense`
- **Database role:** `cookie_defense_app` (restricted application role; do not use the owner role)

## Required secrets

Add these in Cloudflare Dashboard → Workers & Pages → `cookie-defense-api` → Settings → Variables and Secrets → Add secret.

1. `DATABASE_URL` — the Neon connection string for database `cookie_defense`, using role `cookie_defense_app`.
2. `SESSION_SECRET` — a newly generated random value with at least 32 characters. Do not reuse the Neon password.

Do not put either value in this repository, in GitHub Actions variables, or in a `VITE_*` variable.

## Allowed browser origins

- `https://canaltelegram666-afk.github.io`
- `http://localhost:5173`
- `http://127.0.0.1:5173`

If the site later moves to a custom domain, update the origin allowlist in `src/index.js` and redeploy the Worker.

## Health check

After adding both secrets, open:

`https://cookie-defense-api.canaltelegram666.workers.dev/health`

Expected response:

`{"ok":true,"service":"cookie-defense-api"}`
