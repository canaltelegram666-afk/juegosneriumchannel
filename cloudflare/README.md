# NERIUM Community and Games — Cloudflare Workers

This repository contains four independent Workers. Each has its own entrypoint, Wrangler config, package and deployment root.

| Worker | Root directory | Purpose |
|---|---|---|
| `nerium-community` | `/cloudflare/nerium-community` | Telegram community bot, menu and album cron |
| `nerium-game` | `/cloudflare/nerium-game` | Shared Telegram WebApp authentication and game API |
| `nerium-flor` | `/cloudflare/nerium-flor` | Flor page, Flor API and Game service binding |
| `nerium-mascota` | `/cloudflare/nerium-mascota` | Mascota page, Mascota API and Game service binding |

Each Worker uses:
- Build command: `npm run build` (Wrangler dry-run)
- Production deploy command: `npx wrangler deploy --config wrangler.jsonc`
- Preview deploy command: `npx wrangler preview --config wrangler.jsonc`

## Migrated source

The branch `cloudflare/migration-baseline` contains:
- Community Telegram handler, Neon helper, link commands and album processor
- Shared Neon-backed Game API and Telegram Mini App authentication
- Separate Flor and Mascota API handlers and static pages
- Community 15-minute Cron trigger
- Service bindings from Flor and Mascota to Game

## Validation

All four Worker dry-run builds passed on 2026-11-26:
https://github.com/canaltelegram666-afk/juegosneriumchannel/actions/runs/45885085045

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

## Deployment gate

- The four Workers currently deployed in Cloudflare are still the `migration_scaffold` versions. The migrated source in this branch has not been deployed.
- Cloudflare currently reports **zero Workers Build tokens** and **no Builds configuration** for these Workers.
- The account's Cloudflare connection is OAuth-only and cannot access the API-token management endpoint required to create the Build credential.
- The Worker subdomains are enabled, but preview subdomains are disabled.
- Create a Workers Builds API token in the Cloudflare dashboard, connect this repository, and configure the preview branch before deploying the migrated source.
- Keep the PR draft and all Vercel production routes/webhooks unchanged until preview runtime tests pass.
