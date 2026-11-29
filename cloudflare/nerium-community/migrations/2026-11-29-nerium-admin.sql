-- NERIUM ADMIN: moderation audit, domain whitelist, pending confirmations and settings.
-- Safe additive migration. Does not alter existing community tables.

CREATE TABLE IF NOT EXISTS community.nerium_admin_audit (
  id BIGSERIAL PRIMARY KEY,
  chat_id BIGINT NOT NULL,
  actor_telegram_id BIGINT NOT NULL,
  target_telegram_id BIGINT,
  action TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'success',
  reason TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS nerium_admin_audit_created_idx
  ON community.nerium_admin_audit (created_at DESC);

CREATE INDEX IF NOT EXISTS nerium_admin_audit_target_idx
  ON community.nerium_admin_audit (target_telegram_id, created_at DESC);

CREATE TABLE IF NOT EXISTS community.nerium_link_whitelist (
  domain TEXT PRIMARY KEY,
  added_by BIGINT NOT NULL,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS community.nerium_admin_pending_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_telegram_id BIGINT NOT NULL,
  action TEXT NOT NULL,
  target_telegram_id BIGINT,
  domain TEXT,
  reason TEXT,
  parameters JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','completed','cancelled')),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '5 minutes'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS nerium_admin_pending_expiry_idx
  ON community.nerium_admin_pending_actions (expires_at);

CREATE TABLE IF NOT EXISTS community.nerium_admin_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_by BIGINT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Link protection remains disabled until an authorized STAFF admin enables it.
INSERT INTO community.nerium_admin_settings (key, value)
VALUES ('link_protection_enabled', 'false'::jsonb)
ON CONFLICT (key) DO NOTHING;
