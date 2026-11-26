# NERIUM Community and Games — Cloudflare Workers

The repository contains four independent Workers. Each has its own entrypoint, Wrangler config, package and deployment root.

| Worker | Root directory | Purpose |
|---|---|---|
| `nerium-community` | `/cloudflare/nerium-community` | Telegram community bot, menu and album cron |
| `nerium-game` | `/cloudflare/nerium-game` | Shared Telegram WebApp authentication and game API |
| `nerium-flor` | `/cloudflare/nerium-flor` | Flor page, Flor API and Game service binding |
| `nerium-mascota` | `/cloudflare/nerium-mascota` | Mascota page, Mascota API and Game service binding |

Each Worker uses:
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy --config wrangler.jsonc`
- Preview command: `npx wrangler preview`

## Runtime variables and secrets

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

Use the existing Neon preview branch for Cloudflare validation, not the live main branch. At production cutover, change the DB URLs to the corresponding main-branch role connections. Enter Telegram/GamsGo secrets directly in Cloudflare; never commit them.

## Implementation status

- Community: full Telegram webhook handler and album processor ported; scheduled every 15 minutes.
- Game: shared Neon-backed Telegram WebApp API ported.
- Flor: Flor API, static Mini App, and Game service binding ported.
- Mascota: Mascota API, static Mini App, group notifications, and Game service binding ported.
- Mascota progress notification button repaired in the Cloudflare copy.
- Worker Build configurations and runtime secrets still need setup.
- All Vercel domains, webhooks and production traffic remain unchanged.
