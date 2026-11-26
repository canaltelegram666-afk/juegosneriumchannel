# NERIUM Community and Games — Cloudflare Workers

The games repository now contains four separate Worker configurations:

- nerium-community: Telegram community bot/webhook, channel processing and album cron.
- nerium-game: shared game API and common game operations.
- nerium-flor: Flor del Dinero web app and Flor-specific API.
- nerium-mascota: Mascota del Grupo web app and Mascota-specific API.

Each Worker is an independent Cloudflare resource with its own Wrangler config and entrypoint. This branch currently contains health-only migration scaffolds; the existing Vercel handlers and static HTML have not yet been ported.

## Secret mapping (names only)

### Community
- DATABASE_URL
- TG_TOKEN
- TG_GROUP
- TG_SOURCE_CHANNEL
- TG_FORWARD_ENABLED
- CRON_SECRET
- GAMSGO_VIEW_ID
- GAMSGO_SUBSCRIPTION_ID
- GAMSGO_TOPIC_ID

### Game
- DATABASE_URL
- TG_TOKEN
- TG_GROUP

### Flor
- DATABASE_URL
- TG_TOKEN
- TG_CANAL

### Mascota
- DATABASE_URL
- TG_TOKEN
- TG_GROUP

Values must be entered as Cloudflare Worker secrets or variables. Never commit credentials.

## Current status

- Four independent Worker resources created in Cloudflare.
- workers.dev enabled for all four.
- Health-only scaffolds deployed.
- Production web pages, bot webhook and album schedule remain on Vercel.
- GitHub/Cloudflare Builds integration is not connected yet.
