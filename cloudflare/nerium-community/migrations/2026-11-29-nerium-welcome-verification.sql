-- NERIUM COMMUNITY: configurable welcome, member CAPTCHA and service-message cleanup.
-- Additive migration. CAPTCHA and cleanup start disabled until STAFF has tested permissions.

CREATE TABLE IF NOT EXISTS community.nerium_member_verifications (
  chat_id BIGINT NOT NULL,
  telegram_id BIGINT NOT NULL,
  username TEXT,
  first_name TEXT,
  challenge_token TEXT NOT NULL,
  challenge_answer INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','processing','verified','expired','kicked','failed')),
  expires_at TIMESTAMPTZ NOT NULL,
  welcome_message_id BIGINT,
  challenge_message_id BIGINT,
  restore_permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TIMESTAMPTZ,
  PRIMARY KEY (chat_id, telegram_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS nerium_member_verifications_token_idx
  ON community.nerium_member_verifications (challenge_token);

CREATE INDEX IF NOT EXISTS nerium_member_verifications_expiry_idx
  ON community.nerium_member_verifications (chat_id, expires_at)
  WHERE status = 'pending';

INSERT INTO community.nerium_admin_settings (key, value)
VALUES
  ('welcome_enabled', 'true'::jsonb),
  ('welcome_text', to_jsonb('👋 ¡Bienvenido/a a NERIUM Community, {first_name}!

Consulta el canal oficial y los recursos de la comunidad. Para buscar publicaciones, escribe #busco seguido del título, autor o palabras clave.

¡Que disfrutes de la comunidad!'::text)),
  ('member_verification_enabled', 'false'::jsonb),
  ('member_verification_timeout_minutes', '5'::jsonb),
  ('cleanup_service_messages', 'false'::jsonb)
ON CONFLICT (key) DO NOTHING;
