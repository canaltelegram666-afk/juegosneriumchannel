# Cookie Defense API — Cloudflare Worker

- **Worker:** `cookie-defense-api`
- **URL:** `https://cookie-defense-api.canaltelegram666.workers.dev`
- **Source:** `src/index.js`
- **Database:** Neon project `COOKIE-DEFENSE-HOLIDAY-SIEGE`, database `cookie_defense`
- **Database role:** `cookie_defense_app` (restricted application role; do not use the owner role)

## Required secrets

The Worker has both required secrets configured:

- `DATABASE_URL` — Neon connection string for database `cookie_defense`, using role `cookie_defense_app`.
- `SESSION_SECRET` — random signing secret (32+ characters).

Secret values are stored only in Cloudflare and must not be added to this repository, GitHub Actions variables, or any `VITE_*` variable. If either secret is rotated, update it in Cloudflare Worker settings.

## Allowed browser origins

- `https://canaltelegram666-afk.github.io`
- `http://localhost:5173`
- `http://127.0.0.1:5173`

If the site later moves to a custom domain, update the origin allowlist in `src/index.js` and redeploy the Worker.

## Health check

After deployment, open:

`https://cookie-defense-api.canaltelegram666.workers.dev/health`

Expected response:

`{"ok":true,"service":"cookie-defense-api"}`
