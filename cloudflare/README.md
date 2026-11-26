# NERIUM Community and Games — Cloudflare Workers

This repository contains four independent Workers. Each has its own entrypoint, Wrangler config, package and deployment root.

| Worker | Root directory | Purpose |
|---|---|---|
| `nerium-community` | `/cloudflare/nerium-community` | Telegram community bot, menu and album cron |
| `nerium-game` | `/cloudflare/nerium-game` | Shared Telegram WebApp authentication and game API |
| `nerium-flor` | `/cloudflare/nerium-flor` | Flor page, Flor API and Game service binding |
| `nerium-mascota` | `/cloudflare/nerium-mascota` | Mascota page, Mascota API and Game service binding |

Repository connection: `cdb7eeeb-6a73-4a56-a7bc-e79f7890bb0c`  
Build command for each Worker: `npm run build`  
Preview deploy command: `npx wrangler preview --config wrangler.jsonc`  
Production deploy command: `npx wrangler deploy --config wrangler.jsonc`

## Migrated source

The branch `cloudflare/migration-baseline` contains:
- Community Telegram handler, Neon helper, link commands and album processor
- Shared Neon-backed Game API and Telegram Mini App authentication
- Separate Flor and Mascota API handlers and static pages
- Community 15-minute Cron trigger
- Service bindings from Flor and Mascota to Game

## Validation

All four Worker dry-run builds passed:
https://github.com/canaltelegram666-afk/juegosneriumchannel/actions/runs/45885320504

The check installs dependencies, checks entrypoint syntax, and runs `wrangler deploy --dry-run` for each Worker. This verifies packaging/build only; it is not a remote runtime or integration test.

## Runtime secrets

### Community
- `DATABASE_URL` — Neon role `community_app`
- `TG_TOKEN`
- `TG_GROUP`
- `TG_SOURCE_CHANNEL`
- `TG_FORWARD_ENABLED` (ordinary variable)
- `CRON_SECRET`
- `GAMSGO_VIEW_ID`
- `GAMSGO_SUBSCRIPTION_ID`
- `GAMSGO_TOPIC_ID`

### Game
- `DATABASE_URL` — Neon community schema role
- `TG_TOKEN`
- `TG_GROUP`

### Flor
- `DATABASE_URL` — Neon community schema role
- `TG_TOKEN`
- `TG_CANAL`
- `CRON_SECRET`

### Mascota
- `DATABASE_URL` — Neon community schema role
- `TG_TOKEN`
- `TG_GROUP`
- `CRON_SECRET`

Use the existing Neon preview branch for validation, not the live main branch. Enter Telegram/GamsGo secrets directly in Cloudflare; never commit them.

## Workers Builds status

- GitHub repository connection was successfully created/updated in Cloudflare.
- The Cloudflare Builds API currently returns **zero Build tokens** for this account, and no Build configuration exists for these four Workers.
- A regular Cloudflare API token is not the same as a Workers Builds deployment token. In one of these Worker's Cloudflare dashboards, open **Settings → Builds → API token** and create/select a Build token. Once created, it should appear in `GET /accounts/{account_id}/builds/tokens`.
- The planned Builds configuration will use `main` as the production branch, with production deploys disabled during this migration; `cloudflare/migration-baseline` will be tested as a Preview branch only.
- Vercel remains production. No DNS, domain, Telegram webhook, or production cutover is included.

## Cloudflare preview pipeline

Workers Builds is connected to this repository. Automatic builds and Previews are enabled for all four Workers. Production branch is `main`; the migration branch `cloudflare/migration-baseline` is reserved for Preview builds. Each Worker has its own root directory and runs `npx wrangler preview --config wrangler.jsonc` for previews. No production branch was changed.
